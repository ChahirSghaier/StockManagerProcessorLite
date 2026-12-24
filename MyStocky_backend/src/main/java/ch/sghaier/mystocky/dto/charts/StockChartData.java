package ch.sghaier.mystocky.dto.charts;


import java.util.List;

public record StockChartData(
        List<String> labels,
        List<SimplePieDataset> datasets
) {}
