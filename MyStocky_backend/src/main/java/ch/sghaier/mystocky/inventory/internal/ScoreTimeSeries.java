package ch.sghaier.mystocky.inventory.internal;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class ScoreTimeSeries {

    private static final int MAX_SNAPSHOTS = 1000;
    private final ConcurrentLinkedDeque<ScoreSnapshot> snapshots = new ConcurrentLinkedDeque<>();

    private final StockMutationAuditor auditor;
    private final StockMutationTraceGraph traceGraph;

    public record ScoreSnapshot(Instant timestamp, double score, long produced, long missing, long traceCount) {}

    public void record() {
        long produced = auditor.getMovementProducedCount();
        long missing = auditor.getMovementMissingCount();
        long total = produced + missing;
        double missingRatio = total > 0 ? (double) missing / total : 0;
        double score = Math.max(0, 1.0 - missingRatio * 0.5);
        snapshots.addFirst(new ScoreSnapshot(Instant.now(), score, produced, missing, traceGraph.getTraceCount()));
        while (snapshots.size() > MAX_SNAPSHOTS) {
            snapshots.pollLast();
        }
    }

    public RollingStats computeStats() {
        return computeStats(24 * 60); // default 24h at 1min intervals, but we use count
    }

    public RollingStats computeStats(int maxSnapshots) {
        List<ScoreSnapshot> window = snapshots.stream()
            .limit(maxSnapshots).collect(Collectors.toList());
        if (window.isEmpty()) {
            return new RollingStats(0, 1.0, 1.0, 0, 0, 0, 0, "stable");
        }

        List<Double> scores = window.stream().map(ScoreSnapshot::score).collect(Collectors.toList());
        double sum = scores.stream().mapToDouble(Double::doubleValue).sum();
        double mean = sum / scores.size();
        double min = scores.stream().mapToDouble(Double::doubleValue).min().orElse(mean);
        double max = scores.stream().mapToDouble(Double::doubleValue).max().orElse(mean);

        List<Double> sorted = new ArrayList<>(scores);
        Collections.sort(sorted);
        double p95 = sorted.get((int) Math.ceil(0.95 * sorted.size()) - 1);

        double variance = scores.stream().mapToDouble(s -> Math.pow(s - mean, 2)).sum() / scores.size();
        double stddev = Math.sqrt(variance);

        String trend;
        if (window.size() >= 10) {
            double recent = scores.subList(0, Math.min(10, scores.size())).stream()
                .mapToDouble(Double::doubleValue).average().orElse(mean);
            double older = scores.subList(scores.size() - Math.min(10, scores.size()), scores.size()).stream()
                .mapToDouble(Double::doubleValue).average().orElse(mean);
            double diff = recent - older;
            trend = diff > 0.02 ? "improving" : diff < -0.02 ? "degrading" : "stable";
        } else {
            trend = "insufficient_data";
        }

        return new RollingStats(window.size(), mean, p95, stddev, min, max,
            window.get(0).timestamp().getEpochSecond(), trend);
    }

    public record RollingStats(
        long sampleCount,
        double mean,
        double p95,
        double stddev,
        double min,
        double max,
        long lastTimestamp,
        String trend
    ) {}
}
