package ch.sghaier.mystocky.services.monitoring;

import ch.sghaier.mystocky.decision.DecisionSignal;
import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Service;

@Service
public class DecisionMetricsService {

    private static final int RECENT_LIMIT = 50;

    private final AtomicLong evaluationCount = new AtomicLong(0);
    private final AtomicLong alertCount = new AtomicLong(0);
    private final AtomicLong recommendationCount = new AtomicLong(0);
    private final AtomicLong insightCount = new AtomicLong(0);
    private final AtomicLong totalLatencyMs = new AtomicLong(0);
    private final Map<String, MetricBucket> byEntityType = new ConcurrentHashMap<>();
    private final Map<String, MetricBucket> byRule = new ConcurrentHashMap<>();
    private final Map<RiskLevel, AtomicLong> byRiskLevel = new ConcurrentHashMap<>();
    private final ArrayDeque<DecisionEvaluationSample> recentEvaluations = new ArrayDeque<>();

    public void recordEvaluation(int signalCount, int alertCount, int recommendationCount, int insightCount, long latencyMs) {
        this.evaluationCount.incrementAndGet();
        this.alertCount.addAndGet(alertCount);
        this.recommendationCount.addAndGet(recommendationCount);
        this.insightCount.addAndGet(insightCount);
        this.totalLatencyMs.addAndGet(latencyMs);
    }

    public void recordEvaluation(String entityType, String entityId, List<String> evaluatedRules,
            List<DecisionSignal> signals, long latencyMs) {
        List<DecisionSignal> safeSignals = signals == null ? List.of() : signals;
        int alerts = countType(safeSignals, SignalType.ALERT);
        int recommendations = countType(safeSignals, SignalType.RECOMMENDATION);
        int insights = safeSignals.size() - alerts - recommendations;

        recordEvaluation(safeSignals.size(), alerts, recommendations, insights, latencyMs);

        String normalizedEntityType = normalize(entityType, "UNKNOWN");
        byEntityType.computeIfAbsent(normalizedEntityType, ignored -> new MetricBucket())
                .record(safeSignals.size(), alerts, recommendations, insights, latencyMs);

        List<String> rules = evaluatedRules == null ? List.of() : evaluatedRules;
        for (String ruleName : rules) {
            byRule.computeIfAbsent(normalize(ruleName, "UNKNOWN_RULE"), ignored -> new MetricBucket())
                    .record(0, 0, 0, 0, latencyMs);
        }
        for (DecisionSignal signal : safeSignals) {
            String ruleName = normalize(signal.getRuleName(), "UNKNOWN_RULE");
            int alert = signal.getType() == SignalType.ALERT ? 1 : 0;
            int recommendation = signal.getType() == SignalType.RECOMMENDATION ? 1 : 0;
            int insight = signal.getType() == SignalType.INSIGHT ? 1 : 0;
            byRule.computeIfAbsent(ruleName, ignored -> new MetricBucket())
                    .recordSignal(alert, recommendation, insight);
            if (signal.getRiskLevel() != null) {
                byRiskLevel.computeIfAbsent(signal.getRiskLevel(), ignored -> new AtomicLong()).incrementAndGet();
            }
        }

        synchronized (recentEvaluations) {
            recentEvaluations.addFirst(new DecisionEvaluationSample(
                    normalizedEntityType,
                    normalize(entityId, "unknown"),
                    List.copyOf(rules),
                    safeSignals.size(),
                    alerts,
                    recommendations,
                    insights,
                    latencyMs,
                    Instant.now()
            ));
            while (recentEvaluations.size() > RECENT_LIMIT) {
                recentEvaluations.removeLast();
            }
        }
    }

    public DecisionMetricsSnapshot getSnapshot() {
        long evals = evaluationCount.get();
        return new DecisionMetricsSnapshot(
                evals,
                alertCount.get(),
                recommendationCount.get(),
                insightCount.get(),
                average(totalLatencyMs.get(), evals)
        );
    }

    public DecisionMetricsDetailSnapshot getDetailedSnapshot() {
        Map<String, MetricBucketSnapshot> entityBreakdown = snapshotBuckets(byEntityType);
        Map<String, MetricBucketSnapshot> ruleBreakdown = snapshotBuckets(byRule);
        Map<String, Long> riskBreakdown = new LinkedHashMap<>();
        for (RiskLevel riskLevel : RiskLevel.values()) {
            riskBreakdown.put(riskLevel.name(), byRiskLevel.getOrDefault(riskLevel, new AtomicLong(0)).get());
        }

        List<DecisionEvaluationSample> recent;
        synchronized (recentEvaluations) {
            recent = new ArrayList<>(recentEvaluations);
        }

        return new DecisionMetricsDetailSnapshot(
                getSnapshot(),
                entityBreakdown,
                ruleBreakdown,
                riskBreakdown,
                recent
        );
    }

    private int countType(List<DecisionSignal> signals, SignalType type) {
        return (int) signals.stream().filter(signal -> signal.getType() == type).count();
    }

    private Map<String, MetricBucketSnapshot> snapshotBuckets(Map<String, MetricBucket> source) {
        Map<String, MetricBucketSnapshot> result = new LinkedHashMap<>();
        source.entrySet().stream()
                .sorted(Map.Entry.<String, MetricBucket>comparingByValue(Comparator.comparingLong(MetricBucket::evaluations).reversed())
                        .thenComparing(Map.Entry.comparingByKey()))
                .forEach(entry -> result.put(entry.getKey(), entry.getValue().snapshot()));
        return result;
    }

    private String normalize(String value, String fallback) {
        if (value == null || value.isBlank()) return fallback;
        return value.trim();
    }

    private double average(long total, long count) {
        double avgLatency = count > 0 ? (double) total / count : 0.0;
        return Math.round(avgLatency * 10.0) / 10.0;
    }

    private static final class MetricBucket {
        private final AtomicLong evaluations = new AtomicLong(0);
        private final AtomicLong signals = new AtomicLong(0);
        private final AtomicLong alerts = new AtomicLong(0);
        private final AtomicLong recommendations = new AtomicLong(0);
        private final AtomicLong insights = new AtomicLong(0);
        private final AtomicLong latencyMs = new AtomicLong(0);

        void record(int signalCount, int alertCount, int recommendationCount, int insightCount, long latency) {
            evaluations.incrementAndGet();
            signals.addAndGet(signalCount);
            alerts.addAndGet(alertCount);
            recommendations.addAndGet(recommendationCount);
            insights.addAndGet(insightCount);
            latencyMs.addAndGet(latency);
        }

        void recordSignal(int alertCount, int recommendationCount, int insightCount) {
            signals.incrementAndGet();
            alerts.addAndGet(alertCount);
            recommendations.addAndGet(recommendationCount);
            insights.addAndGet(insightCount);
        }

        long evaluations() {
            return evaluations.get();
        }

        MetricBucketSnapshot snapshot() {
            long evals = evaluations.get();
            double avgLatency = evals > 0 ? (double) latencyMs.get() / evals : 0.0;
            return new MetricBucketSnapshot(
                    evals,
                    signals.get(),
                    alerts.get(),
                    recommendations.get(),
                    insights.get(),
                    Math.round(avgLatency * 10.0) / 10.0
            );
        }
    }

    public record DecisionMetricsSnapshot(
            long evaluations,
            long alerts,
            long recommendations,
            long insights,
            double avgLatencyMs
    ) {}

    public record MetricBucketSnapshot(
            long evaluations,
            long signals,
            long alerts,
            long recommendations,
            long insights,
            double avgLatencyMs
    ) {}

    public record DecisionEvaluationSample(
            String entityType,
            String entityId,
            List<String> evaluatedRules,
            int signalCount,
            int alerts,
            int recommendations,
            int insights,
            long latencyMs,
            Instant evaluatedAt
    ) {}

    public record DecisionMetricsDetailSnapshot(
            DecisionMetricsSnapshot total,
            Map<String, MetricBucketSnapshot> byEntityType,
            Map<String, MetricBucketSnapshot> byRule,
            Map<String, Long> byRiskLevel,
            List<DecisionEvaluationSample> recentEvaluations
    ) {}
}
