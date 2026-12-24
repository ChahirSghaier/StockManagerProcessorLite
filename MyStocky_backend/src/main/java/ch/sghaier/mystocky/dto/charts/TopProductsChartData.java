package ch.sghaier.mystocky.dto.charts;


import java.util.List;

public record TopProductsChartData(
        List<String> labels,
        List<TopProductsDataset> datasets,
        List<TopProductInsightResponse> insights
) {}
