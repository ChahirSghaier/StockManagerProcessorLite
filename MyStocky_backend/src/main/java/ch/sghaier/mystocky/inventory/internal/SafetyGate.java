package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineComparison;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineSnapshot;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;

@Component
public class SafetyGate {

    public enum GateResult { PASS, FAIL }
    public enum Severity { INFO, WARN, ALERT }

    public record SoftWarning(String rule, String message, Severity severity) {}

    public record Evaluation(
        GateResult result,
        List<String> hardFailures,
        List<SoftWarning> softWarnings
    ) {
        public boolean passed() { return result == GateResult.PASS; }
    }

    public Evaluation evaluate(SystemMetrics m) {
        List<String> hardFailures = new ArrayList<>();
        List<SoftWarning> softWarnings = new ArrayList<>();

        if (!m.baselineExists()) {
            hardFailures.add("H1: no baseline captured");
        }
        if (!m.baselineIsSafe()) {
            hardFailures.add("H2: baseline compare is not safe");
        }
        if (m.coverageRatio() < 0.95) {
            hardFailures.add("H3: coverage " + format(m.coverageRatio()) + " < 0.95");
        }
        if ("degrading".equals(m.scoreTrend())) {
            hardFailures.add("H4: score trend is DEGRADING");
        }
        if (m.unknownWriteRatio() >= 0.02) {
            hardFailures.add("H5: unknown ratio " + format(m.unknownWriteRatio()) + " >= 0.02");
        }

        if (m.scoreStddev() >= 0.1) {
            softWarnings.add(new SoftWarning("S1", "score stddev " + format(m.scoreStddev()) + " >= 0.1", Severity.INFO));
        }
        if (m.scoreP95() - m.scoreMean() >= 0.2) {
            softWarnings.add(new SoftWarning("S2", "p95-mean gap " + format(m.scoreP95() - m.scoreMean()) + " >= 0.2", Severity.INFO));
        }
        if (m.coverageDeltaFromBaseline() >= 0.05) {
            softWarnings.add(new SoftWarning("S3", "coverage delta " + format(m.coverageDeltaFromBaseline()) + " >= 0.05", Severity.WARN));
        }
        if (m.migrationWriteRatio() >= 0.10) {
            softWarnings.add(new SoftWarning("S4", "migration ratio " + format(m.migrationWriteRatio()) + " >= 0.10", Severity.WARN));
        }

        GateResult result = hardFailures.isEmpty() ? GateResult.PASS : GateResult.FAIL;
        return new Evaluation(result, hardFailures, softWarnings);
    }

    private static String format(double v) {
        return String.format("%.3f", v);
    }
}
