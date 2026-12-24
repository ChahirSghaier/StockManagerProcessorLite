package ch.sghaier.mystocky.inventory.internal;

import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class CertificationWindow {

    private static final int MAX_SAMPLES = 288;
    private static final long SAMPLE_INTERVAL_MS = 300_000;

    private final Deque<CertificationSnapshot> snapshots = new ArrayDeque<>();
    private Instant windowStart = Instant.now();

    public synchronized void append(CertificationSnapshot snapshot) {
        if (snapshots.isEmpty()) {
            windowStart = snapshot.timestamp();
        }
        snapshots.addLast(snapshot);
        while (snapshots.size() > MAX_SAMPLES) {
            snapshots.pollFirst();
        }
    }

    public synchronized void reset() {
        snapshots.clear();
        windowStart = Instant.now();
    }

    public synchronized int size() { return snapshots.size(); }
    public synchronized int maxSamples() { return MAX_SAMPLES; }
    public synchronized Instant windowStart() { return windowStart; }
    public synchronized boolean isFull() { return snapshots.size() >= MAX_SAMPLES; }

    public synchronized StabilityResult evaluateStability() {
        if (snapshots.isEmpty()) return new StabilityResult(false, "no data");

        double maxDrift = snapshots.stream()
            .mapToDouble(CertificationSnapshot::driftMaxAbs)
            .max().orElse(1.0);

        if (maxDrift >= 0.001) {
            return new StabilityResult(false, "max drift " + format(maxDrift) + " >= 0.001");
        }

        double driftVariance = computeVariance(snapshots.stream()
            .mapToDouble(CertificationSnapshot::driftMaxAbs).toArray());
        if (size() >= 6 && driftIncreasing()) {
            return new StabilityResult(false, "drift variance increasing: " + format(driftVariance));
        }

        return new StabilityResult(true, null);
    }

    public synchronized MaturityResult evaluateMaturity() {
        if (snapshots.isEmpty()) return new MaturityResult(false, "no data");

        long degradingCount = snapshots.stream()
            .filter(s -> "degrading".equals(s.scoreTrend()))
            .count();

        if (degradingCount > 6) {
            return new MaturityResult(false, "degrading trend in " + degradingCount + " samples (>6 limit)");
        }

        double avgStddev = snapshots.stream()
            .mapToDouble(CertificationSnapshot::scoreStddev)
            .average().orElse(1.0);
        if (avgStddev >= 0.05) {
            return new MaturityResult(false, "avg stddev " + format(avgStddev) + " >= 0.05");
        }

        double avgUnknown = snapshots.stream()
            .mapToDouble(CertificationSnapshot::unknownWriteRatio)
            .average().orElse(1.0);
        if (avgUnknown >= 0.02) {
            return new MaturityResult(false, "avg unknown ratio " + format(avgUnknown) + " >= 0.02");
        }

        boolean hasBurst = hasUnknownBurst();
        if (hasBurst) {
            return new MaturityResult(false, "unknown write burst detected in 10min window");
        }

        return new MaturityResult(true, null);
    }

    public synchronized Map<String, Object> getStatus() {
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("samples", snapshots.size());
        status.put("maxSamples", MAX_SAMPLES);
        status.put("windowStart", windowStart.toString());
        if (!snapshots.isEmpty()) {
            CertificationSnapshot latest = snapshots.getLast();
            status.put("latestCoverage", latest.coverageRatio());
            status.put("latestTrend", latest.scoreTrend());
            status.put("latestDrift", latest.driftMaxAbs());
            status.put("latestCorrections", latest.reconciliationCorrections());
        }
        return status;
    }

    private boolean driftIncreasing() {
        double[] drifts = snapshots.stream().mapToDouble(CertificationSnapshot::driftMaxAbs).toArray();
        if (drifts.length < 6) return false;
        int half = drifts.length / 2;
        double firstHalf = average(drifts, 0, half);
        double secondHalf = average(drifts, half, drifts.length);
        return secondHalf > firstHalf;
    }

    private boolean hasUnknownBurst() {
        CertificationSnapshot[] arr = snapshots.toArray(new CertificationSnapshot[0]);
        for (int i = 0; i <= arr.length - 2; i++) {
            double avg = (arr[i].unknownWriteRatio() + arr[i + 1].unknownWriteRatio()) / 2.0;
            if (avg > 0.05) return true;
        }
        return false;
    }

    private double computeVariance(double[] values) {
        if (values.length < 2) return 0;
        double mean = average(values, 0, values.length);
        double sum = 0;
        for (double v : values) sum += (v - mean) * (v - mean);
        return sum / values.length;
    }

    private double average(double[] values, int from, int to) {
        double sum = 0;
        for (int i = from; i < to; i++) sum += values[i];
        return (to - from) > 0 ? sum / (to - from) : 0;
    }

    private static String format(double v) { return String.format("%.4f", v); }

    public record StabilityResult(boolean pass, String reason) {}
    public record MaturityResult(boolean pass, String reason) {}
}
