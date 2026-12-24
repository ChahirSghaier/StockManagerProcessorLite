package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.DemandForecastDTO;
import ch.sghaier.mystocky.dto.dashboard.RevenuePointDTO;
import ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa;
import ch.sghaier.mystocky.domain.entity.DailyStockFactJpa;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class FactQueryService {

    private final FinancialFactQueryService financialFactQueryService;
    private final ProductSalesFactQueryService productSalesFactQueryService;
    private final StockFactQueryService stockFactQueryService;

    public FactQueryService(
            FinancialFactQueryService financialFactQueryService,
            ProductSalesFactQueryService productSalesFactQueryService,
            StockFactQueryService stockFactQueryService
    ) {
        this.financialFactQueryService = financialFactQueryService;
        this.productSalesFactQueryService = productSalesFactQueryService;
        this.stockFactQueryService = stockFactQueryService;
    }

    // Financial facets

    public Optional<DailyFinancialFactJpa> getFinancialFact(LocalDate date) {
        return financialFactQueryService.getFinancialFact(date);
    }

    public List<DailyFinancialFactJpa> getFinancialFacts(LocalDate from, LocalDate to) {
        return financialFactQueryService.getFinancialFacts(from, to);
    }

    public Optional<LocalDate> getEarliestFactDate() {
        return financialFactQueryService.getEarliestFactDate();
    }

    public Optional<LocalDate> getLatestFactDate() {
        return financialFactQueryService.getLatestFactDate();
    }

    public boolean hasFinancialFacts() {
        return financialFactQueryService.hasFinancialFacts();
    }

    public BigDecimal sumRevenueTtc(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumRevenueTtc(from, to);
    }

    public BigDecimal sumRevenueHt(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumRevenueHt(from, to);
    }

    public BigDecimal sumGrossProfitHt(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumGrossProfitHt(from, to);
    }

    public BigDecimal sumVatAmount(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumVatAmount(from, to);
    }

    public BigDecimal sumCostHt(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumCostHt(from, to);
    }

    public int sumInvoiceCount(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumInvoiceCount(from, to);
    }

    public int sumPaidInvoiceCount(LocalDate from, LocalDate to) {
        return financialFactQueryService.sumPaidInvoiceCount(from, to);
    }

    public BigDecimal averageTicketTtc(LocalDate from, LocalDate to) {
        return financialFactQueryService.averageTicketTtc(from, to);
    }

    public double paymentRate(LocalDate from, LocalDate to) {
        return financialFactQueryService.paymentRate(from, to);
    }

    public List<RevenuePointDTO> getRevenueChart(int days) {
        return financialFactQueryService.getRevenueChart(days);
    }

    // Stock facets

    public Optional<DailyStockFactJpa> getStockFact(LocalDate date) {
        return stockFactQueryService.getStockFact(date);
    }

    public Optional<DailyStockFactJpa> getLatestStockFact() {
        return stockFactQueryService.getLatestStockFact();
    }

    public boolean hasStockFacts() {
        return stockFactQueryService.hasStockFacts();
    }

    public Double estimateStockCoverageDays() {
        return stockFactQueryService.estimateStockCoverageDays();
    }

    // Product sales facets

    public DemandForecastDTO getDemandForecast() {
        return productSalesFactQueryService.getDemandForecast();
    }

    public BigDecimal estimateRevenueForecast(Map<String, BigDecimal> demandForecast) {
        return productSalesFactQueryService.estimateRevenueForecast(demandForecast);
    }

    public BigDecimal estimateProfitForecast(Map<String, BigDecimal> demandForecast) {
        return productSalesFactQueryService.estimateProfitForecast(demandForecast);
    }
}
