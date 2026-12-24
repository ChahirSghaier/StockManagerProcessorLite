package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.charts.ChartsDataResponse;
import ch.sghaier.mystocky.dto.charts.InvoiceChartData;
import ch.sghaier.mystocky.dto.charts.RevenueChartData;
import ch.sghaier.mystocky.dto.charts.StockChartData;
import ch.sghaier.mystocky.dto.charts.TopProductsChartData;

public interface IDashboardChartsService {

    ChartsDataResponse getAllCharts(String period);

    StockChartData getStockChart(String period);

    InvoiceChartData getInvoiceChart(String period);

    RevenueChartData getRevenueChart(String period);

    TopProductsChartData getTopProductsChart(String period);

    default ChartsDataResponse getAllCharts() {
        return getAllCharts(null);
    }

    default StockChartData getStockChart() {
        return getStockChart(null);
    }

    default InvoiceChartData getInvoiceChart() {
        return getInvoiceChart(null);
    }

    default RevenueChartData getRevenueChart() {
        return getRevenueChart(null);
    }

    default TopProductsChartData getTopProductsChart() {
        return getTopProductsChart(null);
    }
}
