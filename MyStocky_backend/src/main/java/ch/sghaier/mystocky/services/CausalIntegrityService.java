package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.system.CausalHealthReport;
import ch.sghaier.mystocky.dto.system.CausalHealthReport.Anomaly;
import ch.sghaier.mystocky.dto.system.CausalHealthReport.HealthChecks;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class CausalIntegrityService {

    private final JpaIntentLogRepository intentLogRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;

    private static final int SCAN_LIMIT = 1000;

    public CausalHealthReport check() {
        List<IntentLogJpa> intents = intentLogRepository
                .findAllOrderByEmittedAtDesc(PageRequest.of(0, SCAN_LIMIT))
                .getContent();

        List<StockMovementJpa> allMovements = stockMovementRepository.findAll();
        List<CausalEdgeJpa> allEdges = causalEdgeRepository.findAll();

        Set<String> movementIds = allMovements.stream()
                .map(StockMovementJpa::getId)
                .collect(Collectors.toSet());

        Set<String> movementIdsWithEdges = new HashSet<>();
        for (CausalEdgeJpa edge : allEdges) {
            movementIdsWithEdges.add(edge.getFromMovementId());
            movementIdsWithEdges.add(edge.getToMovementId());
        }

        long totalIntents = intents.size();
        long successfulIntents = 0;
        long failedIntents = 0;
        long intentsWithMovements = 0;
        long intentsWithCompleteClosure = 0;
        long intentsWithBrokenChain = 0;
        long intentsWithoutMovementsCount = 0;
        List<Anomaly> anomalies = new ArrayList<>();

        Set<String> intentCorrelationIds = new HashSet<>();
        Map<String, IntentLogJpa> intentByCorrelation = intents.stream()
                .peek(i -> {
                    if (i.getCorrelationId() != null) {
                        intentCorrelationIds.add(i.getCorrelationId());
                    }
                })
                .collect(Collectors.toMap(IntentLogJpa::getId, i -> i));

        for (IntentLogJpa intent : intents) {
            if (intent.isSuccess()) {
                successfulIntents++;
            } else {
                failedIntents++;
            }

            String originType = mapKindToOriginType(intent.getKind());
            if (originType.isEmpty()) continue;

            List<StockMovementJpa> movements = stockMovementRepository
                    .findByOriginTypeAndOriginId(originType, intent.getCorrelationId());

            if (movements.isEmpty()) {
                intentsWithoutMovementsCount++;
                anomalies.add(new Anomaly(
                        "NO_MOVEMENT", intent.getId(), intent.getKind(), "ERROR",
                        "Intent " + intent.getKind() + " (" + intent.getCorrelationId() + ") generated no stock movements"
                ));
            } else {
                intentsWithMovements++;
                boolean hasClosure = false;
                for (StockMovementJpa m : movements) {
                    if (movementIdsWithEdges.contains(m.getId())) {
                        hasClosure = true;
                        break;
                    }
                }
                if (hasClosure) {
                    intentsWithCompleteClosure++;
                } else {
                    intentsWithBrokenChain++;
                    anomalies.add(new Anomaly(
                            "BROKEN_CHAIN", intent.getId(), intent.getKind(), "WARNING",
                            "Intent " + intent.getKind() + " (" + intent.getCorrelationId() + ") has movements but no causal edges"
                    ));
                }
            }
        }

        long orphanMovements = 0;
        Set<String> correlationIdsFromIntents = intents.stream()
                .map(IntentLogJpa::getCorrelationId)
                .filter(c -> c != null)
                .collect(Collectors.toSet());

        for (StockMovementJpa m : allMovements) {
            if (m.getOriginId() != null && !correlationIdsFromIntents.contains(m.getOriginId())) {
                orphanMovements++;
                if (orphanMovements <= 5) {
                    anomalies.add(new Anomaly(
                            "ORPHAN_MOVEMENT", m.getId(), m.getType(), "ERROR",
                            "Stock movement " + m.getId() + " has no matching intent (originId=" + m.getOriginId() + ")"
                    ));
                }
            }
        }

        long orphanEdges = 0;
        for (CausalEdgeJpa edge : allEdges) {
            boolean fromExists = movementIds.contains(edge.getFromMovementId());
            boolean toExists = movementIds.contains(edge.getToMovementId());
            if (!fromExists || !toExists) {
                orphanEdges++;
                if (orphanEdges <= 5) {
                    anomalies.add(new Anomaly(
                            "ORPHAN_EDGE", edge.getId(), "", "ERROR",
                            "Causal edge references non-existent movement: from=" + edge.getFromMovementId() + " to=" + edge.getToMovementId()
                    ));
                }
            }
        }

        double checkScore = computeScore(totalIntents, successfulIntents, failedIntents,
                intentsWithMovements, intentsWithCompleteClosure, intentsWithBrokenChain,
                intentsWithoutMovementsCount, orphanMovements, orphanEdges);

        HealthChecks checks = new HealthChecks(
                totalIntents, successfulIntents, failedIntents,
                intentsWithMovements, intentsWithCompleteClosure, intentsWithBrokenChain,
                intentsWithoutMovementsCount, orphanMovements, orphanEdges
        );

        return new CausalHealthReport(checkScore, CausalHealthReport.computeStatus(checkScore), checks, anomalies);
    }

    private double computeScore(long total, long successful, long failed,
                                long withMovements, long withClosure, long brokenChain,
                                long noMovements, long orphanMv, long orphanEdges) {
        if (total == 0) return 100.0;
        double penalties = 0;
        penalties += failed * 15.0;
        penalties += noMovements * 20.0;
        penalties += brokenChain * 10.0;
        penalties += orphanMv * 15.0;
        penalties += orphanEdges * 10.0;
        double maxPenalty = total * 20.0;
        double raw = 100.0 - (penalties / maxPenalty * 100.0);
        return Math.max(0, Math.min(100, raw));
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
