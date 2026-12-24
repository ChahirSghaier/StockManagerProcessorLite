package ch.sghaier.mystocky.dto.charts;

public record ChartsDataResponse(
        StockChartData stockChart,
        InvoiceChartData invoiceChart,
        RevenueChartData revenueChart,
        TopProductsChartData topProductsChart,
        ChartTemporalSummary temporalSummary,
        String appliedPeriod
) {
}
