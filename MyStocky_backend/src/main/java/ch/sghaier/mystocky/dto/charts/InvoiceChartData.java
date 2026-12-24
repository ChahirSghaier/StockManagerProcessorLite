package ch.sghaier.mystocky.dto.charts;

import java.util.List;

public record InvoiceChartData(
        List<String> labels,
        List<SimplePieDataset> datasets
) {}
