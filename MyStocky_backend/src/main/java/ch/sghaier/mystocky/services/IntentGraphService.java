package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphEdge;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphNode;
import ch.sghaier.mystocky.exception.NotFoundException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class IntentGraphService {

    private final JpaIntentLogRepository intentLogRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;

    private static final int DEFAULT_MAX_DEPTH = 5;

    public CausalGraph buildGraph(String rootIntentId) {
        return buildGraph(rootIntentId, DEFAULT_MAX_DEPTH);
    }

    public CausalGraph buildGraphForMovement(String movementId, int maxDepth) {
        StockMovementJpa movement = stockMovementRepository.findById(movementId)
                .orElseThrow(() -> new NotFoundException("Movement not found: " + movementId));
        if (movement.getOriginId() == null) {
            throw new NotFoundException("Movement has no originId: " + movementId);
        }
        IntentLogJpa intent = intentLogRepository.findByCorrelationId(movement.getOriginId())
                .orElseThrow(() -> new NotFoundException("No intent found for correlationId: " + movement.getOriginId()));
        return buildGraph(intent.getId(), maxDepth);
    }

    public CausalGraph buildGraph(String rootIntentId, int maxDepth) {
        Optional<IntentLogJpa> rootOpt = intentLogRepository.findById(rootIntentId);
        if (rootOpt.isEmpty()) {
            throw new NotFoundException("Intent not found: " + rootIntentId);
        }

        Map<String, GraphNode> nodes = new HashMap<>();
        List<GraphEdge> edges = new ArrayList<>();
        Set<String> visitedIntents = new HashSet<>();
        Set<String> visitedMovements = new HashSet<>();

        Deque<BfsEntry> queue = new ArrayDeque<>();
        queue.add(new BfsEntry(rootIntentId, "INTENT", 0));
        visitedIntents.add(rootIntentId);

        while (!queue.isEmpty()) {
            BfsEntry entry = queue.poll();
            if (entry.depth >= maxDepth) continue;

            if ("INTENT".equals(entry.type)) {
                expandIntent(entry.id, nodes, edges, visitedIntents, visitedMovements, queue, entry.depth, maxDepth);
            } else {
                expandMovement(entry.id, nodes, edges, visitedIntents, visitedMovements, queue, entry.depth, maxDepth);
            }
        }

        return new CausalGraph(rootIntentId, maxDepth, List.copyOf(nodes.values()), edges);
    }

    private void expandIntent(String intentId, Map<String, GraphNode> nodes, List<GraphEdge> edges,
                              Set<String> visitedIntents, Set<String> visitedMovements,
                              Deque<BfsEntry> queue, int depth, int maxDepth) {
        IntentLogJpa intent = intentLogRepository.findById(intentId).orElse(null);
        if (intent == null) return;

        addIntentNode(nodes, intent);

        String originType = mapKindToOriginType(intent.getKind());
        List<StockMovementJpa> movements = stockMovementRepository
                .findByOriginTypeAndOriginId(originType, intent.getCorrelationId());

        for (StockMovementJpa m : movements) {
            if (!visitedMovements.contains(m.getId())) {
                visitedMovements.add(m.getId());
                addMovementNode(nodes, m);
                edges.add(new GraphEdge(intentId, m.getId(), "GENERATED"));
                if (depth + 1 < maxDepth) {
                    queue.add(new BfsEntry(m.getId(), "MOVEMENT", depth + 1));
                }
            }
        }
    }

    private void expandMovement(String movementId, Map<String, GraphNode> nodes, List<GraphEdge> edges,
                                Set<String> visitedIntents, Set<String> visitedMovements,
                                Deque<BfsEntry> queue, int depth, int maxDepth) {
        if (!nodes.containsKey("MOVEMENT:" + movementId)) {
            StockMovementJpa m = stockMovementRepository.findById(movementId).orElse(null);
            if (m == null) return;
            visitedMovements.add(movementId);
            addMovementNode(nodes, m);
        }

        List<CausalEdgeJpa> inEdges = causalEdgeRepository.findByToMovementId(movementId);
        for (CausalEdgeJpa edge : inEdges) {
            String fromId = edge.getFromMovementId();
            edges.add(new GraphEdge(fromId, movementId, edge.getRelationshipType()));
            if (!visitedMovements.contains(fromId)) {
                visitedMovements.add(fromId);
                StockMovementJpa fromMv = stockMovementRepository.findById(fromId).orElse(null);
                if (fromMv != null) {
                    addMovementNode(nodes, fromMv);
                    linkMovementToIntent(fromMv, nodes, edges, visitedIntents, queue, depth, maxDepth);
                    if (depth + 1 < maxDepth) {
                        queue.add(new BfsEntry(fromId, "MOVEMENT", depth + 1));
                    }
                }
            }
        }

        List<CausalEdgeJpa> outEdges = causalEdgeRepository.findByFromMovementId(movementId);
        for (CausalEdgeJpa edge : outEdges) {
            String toId = edge.getToMovementId();
            edges.add(new GraphEdge(movementId, toId, edge.getRelationshipType()));
            if (!visitedMovements.contains(toId)) {
                visitedMovements.add(toId);
                StockMovementJpa toMv = stockMovementRepository.findById(toId).orElse(null);
                if (toMv != null) {
                    addMovementNode(nodes, toMv);
                    linkMovementToIntent(toMv, nodes, edges, visitedIntents, queue, depth, maxDepth);
                    if (depth + 1 < maxDepth) {
                        queue.add(new BfsEntry(toId, "MOVEMENT", depth + 1));
                    }
                }
            }
        }
    }

    private void linkMovementToIntent(StockMovementJpa movement, Map<String, GraphNode> nodes, List<GraphEdge> edges,
                                      Set<String> visitedIntents, Deque<BfsEntry> queue, int depth, int maxDepth) {
        if (movement.getOriginId() == null) return;

        Optional<IntentLogJpa> intentOpt = intentLogRepository.findByCorrelationId(movement.getOriginId());
        if (intentOpt.isEmpty()) return;

        IntentLogJpa intent = intentOpt.get();
        if (!visitedIntents.contains(intent.getId())) {
            visitedIntents.add(intent.getId());
            addIntentNode(nodes, intent);
            edges.add(new GraphEdge(intent.getId(), movement.getId(), "GENERATED"));
            if (depth + 1 < maxDepth) {
                queue.add(new BfsEntry(intent.getId(), "INTENT", depth + 1));
            }
        }
    }

    private void addIntentNode(Map<String, GraphNode> nodes, IntentLogJpa intent) {
        String key = "INTENT:" + intent.getId();
        if (nodes.containsKey(key)) return;
        nodes.put(key, new GraphNode(
                intent.getId(),
                "INTENT",
                intent.getKind(),
                Map.of(
                        "correlationId", intent.getCorrelationId() != null ? intent.getCorrelationId() : "",
                        "source", intent.getSource() != null ? intent.getSource() : "",
                        "success", intent.isSuccess(),
                        "emittedAt", intent.getEmittedAt() != null ? intent.getEmittedAt().toString() : "",
                        "userId", intent.getUserId() != null ? intent.getUserId() : ""
                )
        ));
    }

    private void addMovementNode(Map<String, GraphNode> nodes, StockMovementJpa m) {
        String key = "MOVEMENT:" + m.getId();
        if (nodes.containsKey(key)) return;
        nodes.put(key, new GraphNode(
                m.getId(),
                "STOCK_MOVEMENT",
                m.getType() + " " + m.getQuantite() + " " + m.getUnite(),
                Map.of(
                        "productId", m.getProductId() != null ? m.getProductId() : "",
                        "quantity", m.getQuantite() != null ? m.getQuantite() : 0,
                        "type", m.getType() != null ? m.getType() : "",
                        "timestamp", m.getTimestamp() != null ? m.getTimestamp().toString() : "",
                        "source", m.getLocalisationSource() != null ? m.getLocalisationSource() : "",
                        "destination", m.getLocalisationDestination() != null ? m.getLocalisationDestination() : "",
                        "originType", m.getOriginType() != null ? m.getOriginType() : "",
                        "originId", m.getOriginId() != null ? m.getOriginId() : ""
                )
        ));
    }

    private String mapKindToOriginType(String kind) {
        if (kind == null) return "";
        switch (kind) {
            case "PURCHASE_RECEIPT": return "PURCHASE";
            case "SALES_FULFILLMENT": return "SALE";
            case "TRANSFER_EXECUTION": return "TRANSFER";
            case "RETURN_EXECUTION": return "RETURN";
            case "MANUAL_ADJUSTMENT": return "MANUAL";
            default: return kind;
        }
    }

    private record BfsEntry(String id, String type, int depth) {}
}
