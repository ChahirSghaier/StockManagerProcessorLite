package ch.sghaier.mystocky.dto.system;

import java.util.List;

public record IntentCoverageReport(
    List<CoverageRow> rows,
    Summary summary
) {
    public record CoverageRow(
        String kind,
        String category,
        boolean hasController,
        String graphTraversalStatus,
        boolean hasInbox,
        boolean hasHealth,
        long totalRecorded,
        long totalMovementsGenerated
    ) {}

    public record Summary(
        Metric businessGraphCoverage,
        Metric operationalCoverage,
        Metric intentInstrumentation,
        String overallKernelClosure,
        String architectureStatus
    ) {}

    public record Metric(
        long covered,
        long total,
        double percentage,
        String label
    ) {}
}
