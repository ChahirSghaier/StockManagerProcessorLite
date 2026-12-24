package ch.sghaier.mystocky.dto.audit;

import java.util.List;
import java.util.Map;

public record AuditSummary(
    long total,
    long canonical,
    long normalizable,
    long unknown,
    long aliasesNormalized,
    double coveragePercent,
    List<LegacyEntry> topLegacyValues,
    Map<String, Long> breakdownByUnitCode
) {
    public static double computeCoverage(long canonical, long total) {
        return total == 0 ? 100.0 : Math.round((double) canonical / total * 10000.0) / 100.0;
    }
}
