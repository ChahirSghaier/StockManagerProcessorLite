package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.charts.ChartsDataResponse;
import ch.sghaier.mystocky.dto.charts.InvoiceChartData;
import ch.sghaier.mystocky.dto.charts.RevenueChartData;
import ch.sghaier.mystocky.dto.charts.StockChartData;
import ch.sghaier.mystocky.dto.charts.TopProductsChartData;
import ch.sghaier.mystocky.services.IDashboardChartsService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/charts")
@RequiredArgsConstructor
public class ChartsController {

    private final IDashboardChartsService chartsService;

    @GetMapping("/all")
    @Intent(IntentType.PROJECTION)
    public ChartsDataResponse getAllCharts(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        return chartsService.getAllCharts(firstNotBlank(period, periode));
    }

    @GetMapping("/stock")
    @Intent(IntentType.PROJECTION)
    public StockChartData getStockChart(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        return chartsService.getStockChart(firstNotBlank(period, periode));
    }

    @GetMapping("/invoice")
    @Intent(IntentType.PROJECTION)
    public InvoiceChartData getInvoiceChart(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        return chartsService.getInvoiceChart(firstNotBlank(period, periode));
    }

    @GetMapping("/revenue")
    @Intent(IntentType.PROJECTION)
    public RevenueChartData getRevenueChart(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        return chartsService.getRevenueChart(firstNotBlank(period, periode));
    }

    @GetMapping("/top-products")
    @Intent(IntentType.PROJECTION)
    public TopProductsChartData getTopProductsChart(
            @RequestParam(name = "period", required = false) String period,
            @RequestParam(name = "periode", required = false) String periode
    ) {
        return chartsService.getTopProductsChart(firstNotBlank(period, periode));
    }

    private String firstNotBlank(String primary, String fallback) {
        if (primary != null && !primary.isBlank()) {
            return primary;
        }
        return fallback;
    }
}
