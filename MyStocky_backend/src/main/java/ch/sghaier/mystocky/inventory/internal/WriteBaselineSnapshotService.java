package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.MutationCoverageIndex.CoverageReport;
import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class WriteBaselineSnapshotService {

    private static final int BASELINE_SAMPLE_SIZE = 1000;
    private static final int TIME_SERIES_SAMPLES = 100;

    private final MutationCoverageIndex coverageIndex;
    private final ScoreTimeSeries scoreTimeSeries;
    private final StockMutationTraceGraph traceGraph;

    private BaselineSnapshot baseline;

    public BaselineSnapshot capture() {
        CoverageReport coverage = coverageIndex.compute();
        RollingStats stats = scoreTimeSeries.computeStats(TIME_SERIES_SAMPLES);

        List<WritePathCategory> recentCategories = traceGraph
            .getRecentTraces(BASELINE_SAMPLE_SIZE).stream()
            .map(t -> t.category())
            .collect(Collectors.toList());

        long unknownCount = recentCategories.stream()
            .filter(c -> c == WritePathCategory.UNKNOWN_WRITE)
            .count();
        long totalCount = recentCategories.size();

        List<String> unknownFingerprints = traceGraph
            .getRecentTraces(BASELINE_SAMPLE_SIZE).stream()
            .filter(t -> t.category() == WritePathCategory.UNKNOWN_WRITE)
            .map(t -> t.callerClass() + "." + t.callerMethod())
            .distinct()
            .sorted()
            .collect(Collectors.toList());

        baseline = new BaselineSnapshot(
            Instant.now(),
            coverage.coverageRatio(),
            stats.mean(),
            stats.p95(),
            stats.stddev(),
            unknownCount,
            totalCount,
            coverage.topUnknownCallers().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)),
            unknownFingerprints,
            traceGraph.getTraceCount()
        );
        return baseline;
    }

    public BaselineComparison compare() {
        if (baseline == null) {
            return new BaselineComparison(false, List.of("No baseline captured yet. Call capture() first."),
                null, null, null);
        }

        CoverageReport coverage = coverageIndex.compute();
        RollingStats stats = scoreTimeSeries.computeStats(TIME_SERIES_SAMPLES);

        List<String> currentUnknowns = traceGraph
            .getRecentTraces(BASELINE_SAMPLE_SIZE).stream()
            .filter(t -> t.category() == WritePathCategory.UNKNOWN_WRITE)
            .map(t -> t.callerClass() + "." + t.callerMethod())
            .distinct()
            .sorted()
            .collect(Collectors.toList());

        List<String> newFingerprints = currentUnknowns.stream()
            .filter(f -> !baseline.unknownFingerprints().contains(f))
            .collect(Collectors.toList());

        double scoreDelta = Math.abs(stats.mean() - baseline.scoreMean());
        double coverageDelta = Math.abs(coverage.coverageRatio() - baseline.coverageRatio());

        List<String> warnings = new java.util.ArrayList<>();

        if (coverageDelta > 0.05) {
            warnings.add("Coverage changed by " + String.format("%.2f", coverageDelta)
                + " (baseline: " + String.format("%.2f", baseline.coverageRatio())
                + ", now: " + String.format("%.2f", coverage.coverageRatio()) + ")");
        }
        if (scoreDelta > 0.05) {
            warnings.add("Score mean changed by " + String.format("%.2f", scoreDelta)
                + " (baseline: " + String.format("%.2f", baseline.scoreMean())
                + ", now: " + String.format("%.2f", stats.mean()) + ")");
        }
        if (!newFingerprints.isEmpty()) {
            warnings.add("New UNKNOWN_WRITE fingerprints detected: " + newFingerprints);
        }

        boolean isSafe = warnings.isEmpty();
        return new BaselineComparison(isSafe, warnings, coverage, stats, newFingerprints);
    }

    public boolean hasBaseline() { return baseline != null; }
    public BaselineSnapshot getBaseline() { return baseline; }

    public record BaselineSnapshot(
        Instant timestamp,
        double coverageRatio,
        double scoreMean,
        double scoreP95,
        double scoreStddev,
        long unknownCount,
        long totalSampleCount,
        Map<String, Long> topUnknownCallers,
        List<String> unknownFingerprints,
        long totalTraceCount
    ) {}

    public record BaselineComparison(
        boolean isSafe,
        List<String> warnings,
        CoverageReport currentCoverage,
        RollingStats currentStats,
        List<String> newUnknownFingerprints
    ) {}
}
