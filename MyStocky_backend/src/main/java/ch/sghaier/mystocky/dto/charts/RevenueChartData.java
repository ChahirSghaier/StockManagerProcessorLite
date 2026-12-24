package ch.sghaier.mystocky.dto.charts;

import java.util.List;

public record RevenueChartData(
        List<String> labels,
        List<RevenueDataset> datasets
) {}
