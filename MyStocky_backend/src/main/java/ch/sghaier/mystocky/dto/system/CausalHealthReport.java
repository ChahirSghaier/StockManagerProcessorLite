package ch.sghaier.mystocky.dto.system;

import java.util.List;

public record CausalHealthReport(
    double score,
    String status,
    HealthChecks checks,
    List<Anomaly> anomalies
) {
    public record HealthChecks(
        long totalIntents,
        long successfulIntents,
        long failedIntents,
        long intentsWithMovements,
        long intentsWithCompleteClosure,
        long intentsWithBrokenChain,
        long intentsWithoutMovements,
        long orphanMovements,
        long orphanEdges
    ) {
        public double healthPercentage() {
            if (totalIntents == 0) return 100.0;
            long good = successfulIntents + intentsWithMovements + intentsWithCompleteClosure;
            long bad = failedIntents + intentsWithBrokenChain + intentsWithoutMovements + orphanMovements + orphanEdges;
            return Math.max(0, 100.0 * (good - bad) / totalIntents + 100) / 2;
        }
    }

    public record Anomaly(String type, String intentId, String kind, String severity, String description) {}

    public static String computeStatus(double score) {
        if (score >= 95) return "HEALTHY";
        if (score >= 75) return "WARNING";
        return "CRITICAL";
    }
}
