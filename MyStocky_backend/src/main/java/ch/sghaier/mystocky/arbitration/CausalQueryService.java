package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.AppliedIntent;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.CausalRootEntry;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.CompetingIntent;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.EffectAtResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.TracePathResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhatCausedResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhyResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhoOverruledResponse;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.arbitration.IntentDecisionMapper;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class CausalQueryService {

    private final StateReconstructor reconstructor;
    private final CausalDiffService causalDiffService;
    private final IntentGraphService intentGraphService;
    private final JpaIntentLogRepository intentLogRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;

    public WhyResponse why(String productId, LocalDateTime from, LocalDateTime to) {
        CausalDiffResponse diff = causalDiffService.diff(from, to);
        Map<String, Double> before = reconstructor.reconstructAt(from);
        Map<String, Double> after = reconstructor.reconstructAt(to);

        Map<String, Double> productDelta = new LinkedHashMap<>();
        if (productId != null) {
            double d = after.getOrDefault(productId, 0.0) - before.getOrDefault(productId, 0.0);
            if (d != 0.0) productDelta.put(productId, d);
        } else {
            for (String pid : after.keySet()) {
                double d = after.get(pid) - before.getOrDefault(pid, 0.0);
                if (d != 0.0) productDelta.put(pid, d);
            }
        }

        return new WhyResponse(
                "WHY",
                from, to, productId,
                before, after, productDelta,
                diff.causalExplanation(), diff.netComputation()
        );
    }

    public WhatCausedResponse whatCaused(String productId, String direction, LocalDateTime atTime) {
        Map<String, Double> stateAt = reconstructor.reconstructAt(atTime);
        double currentStock = stateAt.getOrDefault(productId, 0.0);
        Map<String, Double> stateBefore = reconstructor.reconstructAt(atTime.minusMinutes(1));
        double previousStock = stateBefore.getOrDefault(productId, 0.0);
        double delta = currentStock - previousStock;

        boolean isDecrease = "DECREASE".equalsIgnoreCase(direction) || delta < 0;
        if (!isDecrease && !"INCREASE".equalsIgnoreCase(direction)) {
            direction = delta < 0 ? "DECREASE" : "INCREASE";
        }

        List<StockMovementJpa> movements = stockMovementRepository
                .findByProductAndTimestampBetween(productId, atTime.minusMinutes(1), atTime);

        List<CausalRootEntry> roots = new ArrayList<>();
        String terminationReason = "No root intents found";

        for (StockMovementJpa mv : movements) {
            boolean matchesDirection = isDecrease ? mv.getQuantite() < 0 : mv.getQuantite() > 0;
            if (!matchesDirection) continue;

            List<CausalEdgeJpa> inEdges = causalEdgeRepository.findByToMovementId(mv.getId());
            List<CausalEdgeJpa> outEdges = causalEdgeRepository.findByFromMovementId(mv.getId());

            for (CausalEdgeJpa edge : outEdges) {
                StockMovementJpa targetMv = stockMovementRepository.findById(edge.getToMovementId()).orElse(null);
                if (targetMv == null) continue;
                String targetIntentId = findIntentId(targetMv);
                roots.add(new CausalRootEntry(
                        targetIntentId,
                        findIntentKind(targetIntentId),
                        targetMv.getQuantite(),
                        edge.getRelationshipType(),
                        mv.getId()
                ));
            }

            for (CausalEdgeJpa edge : inEdges) {
                StockMovementJpa sourceMv = stockMovementRepository.findById(edge.getFromMovementId()).orElse(null);
                if (sourceMv == null) continue;
                String sourceIntentId = findIntentId(sourceMv);
                roots.add(new CausalRootEntry(
                        sourceIntentId,
                        findIntentKind(sourceIntentId),
                        sourceMv.getQuantite(),
                        edge.getRelationshipType(),
                        mv.getId()
                ));
            }
        }

        if (!roots.isEmpty()) {
            terminationReason = "Chain terminated at P0/P1 boundary";
        }

        return new WhatCausedResponse("WHAT_CAUSED", productId, delta, atTime, roots, terminationReason);
    }

    public WhoOverruledResponse whoOverruled(String intentId) {
        IntentLogJpa target = intentLogRepository.findById(intentId).orElse(null);
        if (target == null) {
            return new WhoOverruledResponse("WHO_OVERRULED", intentId, "NOT_FOUND", List.of(), "Intent not found");
        }

        List<CompetingIntent> competitors = new ArrayList<>();
        String resolution = "No override detected";

        List<StockMovementJpa> movements = stockMovementRepository
                .findByOriginTypeAndOriginId(mapKindToOriginType(target.getKind()), target.getCorrelationId());

        for (StockMovementJpa mv : movements) {
            List<CausalEdgeJpa> edges = causalEdgeRepository.findByToMovementId(mv.getId());
            for (CausalEdgeJpa edge : edges) {
                if ("OVERRULES".equals(edge.getRelationshipType())) {
                    StockMovementJpa fromMv = stockMovementRepository.findById(edge.getFromMovementId()).orElse(null);
                    if (fromMv == null) continue;
                    String fromIntentId = findIntentId(fromMv);
                    String fromKind = findIntentKind(fromIntentId);
                    PriorityClass priority = IntentDecisionMapper.mapKindToPriorityClass(fromKind);
                    competitors.add(new CompetingIntent(fromIntentId, fromKind, priority.name(), "OVERRULES"));
                }
            }
            List<CausalEdgeJpa> outEdges = causalEdgeRepository.findByFromMovementId(mv.getId());
            for (CausalEdgeJpa edge : outEdges) {
                if ("OVERRULES".equals(edge.getRelationshipType())) {
                    StockMovementJpa toMv = stockMovementRepository.findById(edge.getToMovementId()).orElse(null);
                    if (toMv == null) continue;
                    String toIntentId = findIntentId(toMv);
                    String toKind = findIntentKind(toIntentId);
                    PriorityClass priority = IntentDecisionMapper.mapKindToPriorityClass(toKind);
                    competitors.add(new CompetingIntent(toIntentId, toKind, priority.name(), "OVERRULES"));
                }
            }
        }

        if (!competitors.isEmpty()) {
            resolution = "Arbitration resolved via OVERRULES edge; higher priority intent prevailed";
        }

        return new WhoOverruledResponse("WHO_OVERRULED", intentId, target.getKind(), competitors, resolution);
    }

    public TracePathResponse tracePath(String id, String type, int maxDepth) {
        if ("MOVEMENT".equalsIgnoreCase(type)) {
            return new TracePathResponse("TRACE_PATH", id, intentGraphService.buildGraphForMovement(id, maxDepth));
        }
        return new TracePathResponse("TRACE_PATH", id, intentGraphService.buildGraph(id, maxDepth));
    }

    public EffectAtResponse effectAt(String productId, LocalDateTime atTime) {
        Map<String, Double> state = reconstructor.reconstructForProduct(productId, atTime);
        double stockState = state.getOrDefault(productId, 0.0);

        List<StockMovementJpa> movements = stockMovementRepository
                .findByProductAndTimestampBetween(productId, LocalDateTime.MIN, atTime);

        double compensatedDelta = 0.0;
        List<AppliedIntent> applied = new ArrayList<>();
        for (StockMovementJpa mv : movements) {
            if (mv.getTimestamp() != null && !mv.getTimestamp().isAfter(atTime)) {
                String intentId = findIntentId(mv);
                applied.add(new AppliedIntent(
                        intentId,
                        findIntentKind(intentId),
                        mv.getId(), mv.getQuantite(), mv.getType()
                ));

                List<CausalEdgeJpa> compensatesEdges = causalEdgeRepository.findByFromMovementId(mv.getId()).stream()
                        .filter(e -> "COMPENSATES".equals(e.getRelationshipType()))
                        .toList();
                if (!compensatesEdges.isEmpty()) {
                    compensatedDelta += mv.getQuantite();
                }
            }
        }

        return new EffectAtResponse("EFFECT_AT", productId, atTime, stockState, applied, compensatedDelta);
    }

    private String findIntentId(StockMovementJpa mv) {
        if (mv.getOriginId() == null) return "UNKNOWN";
        IntentLogJpa intent = intentLogRepository.findByCorrelationId(mv.getOriginId()).orElse(null);
        return intent != null ? intent.getId() : "UNKNOWN";
    }

    private String findIntentKind(String intentId) {
        if (intentId == null || "UNKNOWN".equals(intentId)) return "UNKNOWN";
        IntentLogJpa intent = intentLogRepository.findById(intentId).orElse(null);
        return intent != null ? intent.getKind() : "UNKNOWN";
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
}
