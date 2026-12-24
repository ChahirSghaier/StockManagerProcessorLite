package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class InboxService {

    private final JpaIntentLogRepository intentLogRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;

    private static final int PAGE_SIZE = 20;

    public Map<String, Object> getInbox(int page, int size) {
        Page<IntentLogJpa> intentsPage = intentLogRepository
                .findAllOrderByEmittedAtDesc(PageRequest.of(page, size > 0 ? size : PAGE_SIZE));

        List<IntentLogJpa> intents = intentsPage.getContent();
        if (intents.isEmpty()) {
            return buildResponse(List.of(), page, intentsPage.getTotalElements(), intentsPage.getTotalPages());
        }

        Map<String, InboxEntryBuilder> builders = new LinkedHashMap<>();
        for (IntentLogJpa intent : intents) {
            builders.put(intent.getId(), new InboxEntryBuilder(intent));
        }

        Map<String, List<StockMovementJpa>> movementsByIntent = loadMovementsByIntent(intents);
        for (var entry : movementsByIntent.entrySet()) {
            InboxEntryBuilder builder = builders.get(entry.getKey());
            if (builder != null) {
                builder.movements.addAll(entry.getValue());
            }
        }

        Set<String> allMovementIds = builders.values().stream()
                .flatMap(b -> b.movements.stream().map(StockMovementJpa::getId))
                .collect(Collectors.toSet());

        if (!allMovementIds.isEmpty()) {
            Map<String, List<CausalEdgeJpa>> edgesByMovement = loadEdgesByMovement(allMovementIds);
            for (InboxEntryBuilder builder : builders.values()) {
                for (StockMovementJpa m : builder.movements) {
                    List<CausalEdgeJpa> edges = edgesByMovement.getOrDefault(m.getId(), List.of());
                    builder.edgeCount += edges.size();
                    if (!edges.isEmpty()) {
                        builder.hasCausalClosure = true;
                    }
                }
            }
        }

        List<Map<String, Object>> entries = new ArrayList<>();
        for (InboxEntryBuilder builder : builders.values()) {
            entries.add(builder.build());
        }

        return buildResponse(entries, page, intentsPage.getTotalElements(), intentsPage.getTotalPages());
    }

    private Map<String, List<StockMovementJpa>> loadMovementsByIntent(List<IntentLogJpa> intents) {
        Map<String, List<StockMovementJpa>> result = new HashMap<>();
        for (IntentLogJpa intent : intents) {
            String originType = mapKindToOriginType(intent.getKind());
            if (originType.isEmpty()) continue;
            List<StockMovementJpa> movements = stockMovementRepository
                    .findByOriginTypeAndOriginId(originType, intent.getCorrelationId());
            result.put(intent.getId(), movements);
        }
        return result;
    }

    private Map<String, List<CausalEdgeJpa>> loadEdgesByMovement(Set<String> movementIds) {
        Map<String, List<CausalEdgeJpa>> result = new HashMap<>();
        for (String mvId : movementIds) {
            List<CausalEdgeJpa> edges = causalEdgeRepository
                    .findByFromMovementIdOrToMovementId(mvId, mvId);
            result.put(mvId, edges);
        }
        return result;
    }

    private Map<String, Object> buildResponse(List<Map<String, Object>> entries, int page,
                                               long totalElements, int totalPages) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("entries", entries);
        response.put("page", page);
        response.put("totalElements", totalElements);
        response.put("totalPages", totalPages);
        return response;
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

    private static class InboxEntryBuilder {
        final String intentId;
        final String kind;
        final String correlationId;
        final String source;
        final String userId;
        final boolean success;
        final LocalDateTime emittedAt;
        final LocalDateTime completedAt;
        final List<StockMovementJpa> movements = new ArrayList<>();
        int edgeCount = 0;
        boolean hasCausalClosure = false;

        InboxEntryBuilder(IntentLogJpa intent) {
            this.intentId = intent.getId();
            this.kind = intent.getKind();
            this.correlationId = intent.getCorrelationId();
            this.source = intent.getSource();
            this.userId = intent.getUserId();
            this.success = intent.isSuccess();
            this.emittedAt = intent.getEmittedAt();
            this.completedAt = intent.getCompletedAt();
        }

        Map<String, Object> build() {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("intentId", intentId);
            entry.put("kind", kind);
            entry.put("correlationId", correlationId);
            entry.put("source", source != null ? source : "");
            entry.put("userId", userId != null ? userId : "");
            entry.put("success", success);
            entry.put("emittedAt", emittedAt != null ? emittedAt.toString() : "");
            entry.put("completedAt", completedAt != null ? completedAt.toString() : "");
            entry.put("movementCount", movements.size());
            entry.put("edgeCount", edgeCount);
            entry.put("hasCausalClosure", hasCausalClosure);
            entry.put("hasMovements", !movements.isEmpty());
            entry.put("chainBroken", !success || (movements.isEmpty()));
            return entry;
        }
    }
}
