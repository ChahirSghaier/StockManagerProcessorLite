package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.CertificationWindow.MaturityResult;
import ch.sghaier.mystocky.inventory.internal.session.SessionCertificationFilter;
import ch.sghaier.mystocky.inventory.internal.CertificationWindow.StabilityResult;
import ch.sghaier.mystocky.inventory.internal.MutationCoverageIndex.CoverageReport;
import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

@Component
@RequiredArgsConstructor
@Slf4j
@ReadDomain(ReadDomainType.ANALYTICAL)
public class ProjectionCertificationEngine {

    private final MutationCoverageIndex coverageIndex;
    private final ScoreTimeSeries scoreTimeSeries;
    private final WriteBaselineSnapshotService baselineService;
    private final StockMutationTraceGraph traceGraph;
    private final MetricsDecisionSink metricsSink;
    private final CertificationWindow window;

    private SessionCertificationFilter sessionFilter;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setSessionFilter(SessionCertificationFilter f) { this.sessionFilter = f; }

    private final AtomicReference<CertificationStatus> status =
        new AtomicReference<>(CertificationStatus.NOT_CERTIFIED);

    private final AtomicInteger correctionsSinceLastSnapshot = new AtomicInteger(0);

    @Getter
    private volatile CertificationSnapshot lastSnapshot = null;

    private volatile String lastReason = "initial";

    @PostConstruct
    void init() {
        log.info("[CERTIFICATION] Engine initialized, status=NOT_CERTIFIED");
    }

    public void recordCorrection() {
        correctionsSinceLastSnapshot.incrementAndGet();
    }

    @Scheduled(fixedDelay = 300000)
    public void evaluate() {
        try {
            CertificationSnapshot snapshot = collectSnapshot();
            lastSnapshot = snapshot;

            if (!snapshot.hardPassed()) {
                transitionTo(CertificationStatus.NOT_CERTIFIED,
                    "hard invariant failed: " + String.join("; ", snapshot.hardFailures()));
                window.reset();
                return;
            }

            window.append(snapshot);

            if (!window.isFull()) {
                transitionTo(CertificationStatus.IN_WINDOW,
                    "accumulating window " + window.size() + "/" + window.maxSamples());
                return;
            }

            StabilityResult stability = window.evaluateStability();
            if (!stability.pass()) {
                transitionTo(CertificationStatus.NOT_CERTIFIED,
                    "stability failed: " + stability.reason());
                window.reset();
                return;
            }

            MaturityResult maturity = window.evaluateMaturity();
            if (!maturity.pass()) {
                transitionTo(CertificationStatus.NOT_CERTIFIED,
                    "maturity failed: " + maturity.reason());
                window.reset();
                return;
            }

            CertificationStatus current = status.get();
            if (current == CertificationStatus.CERTIFIED) {
                boolean stillStable = stability.pass() && maturity.pass();
                if (!stillStable) {
                    transitionTo(CertificationStatus.DEGRADED, "certified but now failing stability/maturity");
                }
            } else {
                transitionTo(CertificationStatus.CERTIFIED, "all gates passed for 24h window");
            }

        } catch (Exception e) {
            log.error("[CERTIFICATION] Evaluation failed: {}", e.getMessage(), e);
        }
    }

    public CertificationStatus getStatus() { return status.get(); }

    public boolean isCertified() { return status.get() == CertificationStatus.CERTIFIED; }

    public Map<String, Object> getDetail() {
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("status", status.get().name());
        detail.put("lastReason", lastReason);
        detail.put("window", window.getStatus());
        CertificationSnapshot snap = lastSnapshot;
        if (snap != null) {
            detail.put("lastSnapshot", Map.of(
                "timestamp", snap.timestamp().toString(),
                "coverage", snap.coverageRatio(),
                "baselineSafe", snap.baselineIsSafe(),
                "trend", snap.scoreTrend(),
                "stddev", snap.scoreStddev(),
                "unknownRatio", snap.unknownWriteRatio(),
                "corrections", snap.reconciliationCorrections(),
                "hardPassed", snap.hardPassed()
            ));
        }
        return detail;
    }

    private CertificationSnapshot collectSnapshot() {
        CoverageReport coverage = coverageIndex.compute();
        RollingStats stats = scoreTimeSeries.computeStats(100);
        boolean baselineSafe = baselineService.hasBaseline() && baselineService.compare().isSafe();

        List<WriteTrace> recentTraces = traceGraph.getRecentTraces(1000);
        List<WriteTrace> nonSessionTraces = sessionFilter != null
            ? sessionFilter.filterNonSession(recentTraces)
            : recentTraces;
        long totalCount = Math.max(nonSessionTraces.size(), 1);

        long unknownCount = nonSessionTraces.stream()
            .filter(t -> t.category() == WritePathCategory.UNKNOWN_WRITE)
            .count();

        int corrections = correctionsSinceLastSnapshot.getAndSet(0);

        List<String> hardFailures = new ArrayList<>();
        if (coverage.coverageRatio() < 0.95) {
            hardFailures.add("H1: coverage " + format(coverage.coverageRatio()) + " < 0.95");
        }
        if (!baselineSafe) {
            hardFailures.add("H2: baseline not safe");
        }

        double driftEstimate = totalCount > 0 ? (double) corrections / totalCount : 0.0;

        return new CertificationSnapshot(
            Instant.now(),
            coverage.coverageRatio(),
            baselineSafe,
            stats.trend() != null ? stats.trend() : "unknown",
            stats.stddev(),
            (double) unknownCount / totalCount,
            corrections,
            driftEstimate,
            hardFailures.isEmpty(),
            hardFailures
        );
    }

    private void transitionTo(CertificationStatus newStatus, String reason) {
        CertificationStatus old = status.getAndSet(newStatus);
        lastReason = reason;
        if (old != newStatus) {
            log.warn("[CERTIFICATION] {} → {}: {}", old, newStatus, reason);
        }
    }

    private static String format(double v) { return String.format("%.4f", v); }
}
