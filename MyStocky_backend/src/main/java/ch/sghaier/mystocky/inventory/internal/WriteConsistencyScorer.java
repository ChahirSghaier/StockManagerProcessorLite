package ch.sghaier.mystocky.inventory.internal;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class WriteConsistencyScorer {

    private final StockMutationAuditor auditor;
    private final InventoryWriteGuard writeGuard;
    private final InventoryMovementAuditService auditService;
    private final MetricsDecisionSink metricsSink;

    public double computeScore() {
        long produced = auditor.getMovementProducedCount();
        long missing = auditor.getMovementMissingCount();
        long total = produced + missing;
        double missingRatio = total > 0 ? (double) missing / total : 0;

        double driftPenalty = 0;
        try {
            List<InventoryDriftReport> drifts = auditService.scanActiveProductsDryRun();
            driftPenalty = Math.min(drifts.size() / 100.0, 0.3);
        } catch (Exception e) {
            log.warn("[CONSISTENCY] Could not compute drift penalty", e);
        }

        double bypassPenalty = 0;
        try {
            long traceCount = writeGuard.getTraceCount();
            long trackedProduced = writeGuard.getProducedCount();
            if (trackedProduced > 0 && Math.abs((double) produced - trackedProduced) > 0) {
                bypassPenalty = 0.2;
            }
        } catch (Exception e) {
            log.warn("[CONSISTENCY] Could not compute bypass penalty", e);
        }

        double penalty = missingRatio * 0.5 + driftPenalty + bypassPenalty;
        return Math.max(0, Math.min(1, 1.0 - penalty));
    }

    public Map<String, Object> getMetrics() {
        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("movementProduced", auditor.getMovementProducedCount());
        metrics.put("movementMissing", auditor.getMovementMissingCount());
        metrics.put("traceCount", writeGuard.getTraceCount());
        metrics.put("consistencyScore", computeScore());
        metrics.put("decisionCounts", metricsSink.getCounts());
        metrics.put("enforcementTier", writeGuard.getPolicyEngine().resolveTier().name());
        return metrics;
    }
}
