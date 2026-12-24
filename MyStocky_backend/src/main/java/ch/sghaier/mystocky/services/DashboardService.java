package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.DashboardEstimativePlanResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.MetricsDTO;
import ch.sghaier.mystocky.dto.dashboard.StatisticsDTO;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.services.dashboard.DashboardActivityQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardEstimativePlanService;
import ch.sghaier.mystocky.services.dashboard.DashboardKpiService;
import ch.sghaier.mystocky.services.dashboard.DashboardOptimizationService;
import ch.sghaier.mystocky.services.dashboard.DashboardSalesQueryService;
import ch.sghaier.mystocky.services.dashboard.DashboardStockQueryService;
import ch.sghaier.mystocky.services.dashboard.MonthWindow;
import ch.sghaier.mystocky.services.dashboard.OptimizationRuntimeSettings;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class DashboardService implements IDashboardService {

    private static final BigDecimal WEIGHT_M0 = new BigDecimal("0.50");
    private static final BigDecimal WEIGHT_M1 = new BigDecimal("0.30");
    private static final BigDecimal WEIGHT_M2 = new BigDecimal("0.20");
    private static final BigDecimal DEMAND_SAFETY_FACTOR = new BigDecimal("1.15");
    private static final BigDecimal OPERATIONAL_CAPACITY_FACTOR = new BigDecimal("0.85");
    private static final BigDecimal PROCUREMENT_BUDGET_FACTOR = new BigDecimal("0.85");
    private static final BigDecimal CATEGORY_CAPACITY_FACTOR = new BigDecimal("0.75");
    private static final int SCALE_MONEY = 3;
    private static final int MAX_OPTIMIZATION_ITERATIONS = 1500;

    private final DashboardActivityQueryService dashboardActivityQueryService;
    private final DashboardSalesQueryService dashboardSalesQueryService;
    private final DashboardStockQueryService dashboardStockQueryService;
    private final DashboardKpiService dashboardKpiService;
    private final DashboardOptimizationService dashboardOptimizationService;
    private final DashboardEstimativePlanService dashboardEstimativePlanService;
    private final DashboardOptimizationSettingsService dashboardOptimizationSettingsService;

    @Override
    public DashboardResponse getDashboardData(String period) {
        log.info("Dashboard data requested");

        LocalDateTime now = LocalDateTime.now();
        List<ProductJpa> allProducts = dashboardStockQueryService.loadProductsForDashboard();
        List<ProductJpa> activeProducts = allProducts.stream()
                .filter(dashboardStockQueryService::isActiveProduct)
                .toList();
        Map<String, Double> stockByProductId = dashboardStockQueryService.loadStockQuantities(allProducts);

        List<Facture> factures = dashboardSalesQueryService.loadFacturesForDashboard();
        Map<String, ProductJpa> productById = dashboardStockQueryService.indexProductsById(activeProducts);
        OptimizationRuntimeSettings runtimeSettings = loadRuntimeSettings();
        Map<String, BigDecimal> demandEstimate = dashboardKpiService.estimateDemandNextMonth(factures, now, runtimeSettings);

        return DashboardResponse.builder()
                .statistics(buildStatistics(activeProducts, factures, productById, stockByProductId, now))
                .recentActivities(dashboardActivityQueryService.getRecentActivities(20))
                .metrics(calculateMetrics(allProducts, factures, productById, stockByProductId, now))
                .kpiIndicatifs(dashboardKpiService.buildKpiIndicatifs(activeProducts, factures, productById, demandEstimate, stockByProductId, now, runtimeSettings))
                .profitOptimization(dashboardOptimizationService.buildProfitOptimization(activeProducts, demandEstimate, stockByProductId, runtimeSettings))
                .build();
    }

    @Override
    public DashboardResponse getStatistics(String period) {
        log.info("Dashboard statistics requested");

        LocalDateTime now = LocalDateTime.now();
        List<ProductJpa> allProducts = dashboardStockQueryService.loadProductsForDashboard();
        List<ProductJpa> activeProducts = allProducts.stream()
                .filter(dashboardStockQueryService::isActiveProduct)
                .toList();
        Map<String, Double> stockByProductId = dashboardStockQueryService.loadStockQuantities(allProducts);

        List<Facture> factures = dashboardSalesQueryService.loadFacturesForDashboard();
        Map<String, ProductJpa> productById = dashboardStockQueryService.indexProductsById(activeProducts);
        OptimizationRuntimeSettings runtimeSettings = loadRuntimeSettings();
        Map<String, BigDecimal> demandEstimate = dashboardKpiService.estimateDemandNextMonth(factures, now, runtimeSettings);

        return DashboardResponse.builder()
                .statistics(buildStatistics(activeProducts, factures, productById, stockByProductId, now))
                .metrics(calculateMetrics(allProducts, factures, productById, stockByProductId, now))
                .kpiIndicatifs(dashboardKpiService.buildKpiIndicatifs(activeProducts, factures, productById, demandEstimate, stockByProductId, now, runtimeSettings))
                .profitOptimization(dashboardOptimizationService.buildProfitOptimization(activeProducts, demandEstimate, stockByProductId, runtimeSettings))
                .build();
    }

    @Override
    public DashboardResponse getDashboardData() {
        return getDashboardData(null);
    }

    @Override
    public DashboardResponse getStatistics() {
        return getStatistics(null);
    }

    @Override
    public DashboardResponse getRecentActivities(int limit) {
        int safeLimit = Math.max(1, limit);
        log.info("Dashboard recent activities requested: {}", safeLimit);

        return DashboardResponse.builder()
                .recentActivities(dashboardActivityQueryService.getRecentActivities(safeLimit))
                .build();
    }

    @Override
    public DashboardEstimativePlanResponse getEstimativePlan(int horizonMonths) {
        DashboardResponse dashboard = getDashboardData();
        return dashboardEstimativePlanService.buildEstimativePlan(horizonMonths, dashboard);
    }

    private StatisticsDTO buildStatistics(
            List<ProductJpa> activeProducts,
            List<Facture> factures,
            Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId,
            LocalDateTime now
    ) {
        MonthWindow currentMonth = monthWindow(now);

        int totalProducts = activeProducts.size();
        BigDecimal totalStockValue = dashboardStockQueryService.calculateTotalStockValue(activeProducts, stockByProductId);
        int pendingInvoices = (int) factures.stream()
                .filter(facture -> facture != null && facture.getStatut() != FactureStatus.PAYEE)
                .count();

        List<Facture> paidSalesThisMonth = dashboardSalesQueryService.extractPaidSalesInvoicesForWindow(factures, currentMonth);
        List<Facture> purchaseInvoicesThisMonth = factures.stream()
                .filter(dashboardSalesQueryService::isPurchaseInvoiceForStock)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), currentMonth))
                .toList();

        BigDecimal monthlySalesRevenue = dashboardSalesQueryService.sumInvoiceAmount(paidSalesThisMonth);
        BigDecimal monthlyPurchaseAmount = dashboardSalesQueryService.sumInvoiceAmount(purchaseInvoicesThisMonth);
        BigDecimal monthlySalesCost = dashboardKpiService.estimateSalesCost(paidSalesThisMonth, productById, stockByProductId);
        BigDecimal monthlyGrossProfit = monthlySalesRevenue.subtract(monthlySalesCost);
        BigDecimal monthlyNetCashFlow = monthlySalesRevenue.subtract(monthlyPurchaseAmount);

        return StatisticsDTO.builder()
                .totalProducts(totalProducts)
                .totalStockValue(scaleMoney(totalStockValue))
                .pendingInvoices(pendingInvoices)
                .monthlyRevenue(scaleMoney(monthlySalesRevenue))
                .salesInvoicesCount(paidSalesThisMonth.size())
                .purchaseInvoicesCount(purchaseInvoicesThisMonth.size())
                .monthlySalesRevenue(scaleMoney(monthlySalesRevenue))
                .monthlyPurchases(scaleMoney(monthlyPurchaseAmount))
                .monthlyGrossProfit(scaleMoney(monthlyGrossProfit))
                .monthlyNetCashFlow(scaleMoney(monthlyNetCashFlow))
                .build();
    }

    private MetricsDTO calculateMetrics(
            List<ProductJpa> allProducts,
            List<Facture> factures,
            Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId,
            LocalDateTime now
    ) {
        MonthWindow currentMonth = monthWindow(now);
        MonthWindow previousMonth = monthWindow(now.minusMonths(1));

        double productsCurrent = allProducts.stream()
                .filter(product -> isInWindow(dashboardStockQueryService.resolveProductActivityTimestamp(product), currentMonth))
                .count();
        double productsPrevious = allProducts.stream()
                .filter(product -> isInWindow(dashboardStockQueryService.resolveProductActivityTimestamp(product), previousMonth))
                .count();

        double invoicesCurrent = factures.stream()
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), currentMonth))
                .count();
        double invoicesPrevious = factures.stream()
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), previousMonth))
                .count();

        double salesInvoicesCurrent = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoice)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), currentMonth))
                .count();
        double salesInvoicesPrevious = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoice)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), previousMonth))
                .count();

        double purchaseInvoicesCurrent = factures.stream()
                .filter(dashboardSalesQueryService::isPurchaseInvoiceForStock)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), currentMonth))
                .count();
        double purchaseInvoicesPrevious = factures.stream()
                .filter(dashboardSalesQueryService::isPurchaseInvoiceForStock)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), previousMonth))
                .count();

        BigDecimal revenueCurrent = dashboardSalesQueryService.sumSalesRevenueForWindow(factures, currentMonth);
        BigDecimal revenuePrevious = dashboardSalesQueryService.sumSalesRevenueForWindow(factures, previousMonth);

        BigDecimal grossProfitCurrent = computeGrossProfitForWindow(factures, productById, stockByProductId, currentMonth);
        BigDecimal grossProfitPrevious = computeGrossProfitForWindow(factures, productById, stockByProductId, previousMonth);

        BigDecimal stockFlowCurrent = computeNetInventoryFlowValue(factures, productById, stockByProductId, currentMonth);
        BigDecimal stockFlowPrevious = computeNetInventoryFlowValue(factures, productById, stockByProductId, previousMonth);

        return MetricsDTO.builder()
                .productsChangePercent(roundPercent(safePercentChange(productsCurrent, productsPrevious)))
                .stockChangePercent(roundPercent(safePercentChange(
                        stockFlowCurrent.doubleValue(), stockFlowPrevious.doubleValue())))
                .invoicesChangePercent(roundPercent(safePercentChange(invoicesCurrent, invoicesPrevious)))
                .revenueChangePercent(roundPercent(safePercentChange(
                        revenueCurrent.doubleValue(), revenuePrevious.doubleValue())))
                .salesInvoicesChangePercent(roundPercent(safePercentChange(salesInvoicesCurrent, salesInvoicesPrevious)))
                .purchaseInvoicesChangePercent(roundPercent(safePercentChange(purchaseInvoicesCurrent, purchaseInvoicesPrevious)))
                .grossProfitChangePercent(roundPercent(safePercentChange(
                        grossProfitCurrent.doubleValue(), grossProfitPrevious.doubleValue())))
                .build();
    }

    private BigDecimal computeNetInventoryFlowValue(
            List<Facture> factures, Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId, MonthWindow monthWindow) {
        BigDecimal purchaseValue = factures.stream()
                .filter(dashboardSalesQueryService::isPurchaseInvoiceForStock)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), monthWindow))
                .map(Facture::getMontantTTC)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal salesCost = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoiceForDemand)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveRevenueTimestamp(facture), monthWindow))
                .map(facture -> dashboardKpiService.estimateInvoiceCost(facture, productById, stockByProductId))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return purchaseValue.subtract(salesCost);
    }

    private BigDecimal computeGrossProfitForWindow(
            List<Facture> factures, Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId, MonthWindow monthWindow) {
        List<Facture> paidSales = dashboardSalesQueryService.extractPaidSalesInvoicesForWindow(factures, monthWindow);
        BigDecimal revenue = dashboardSalesQueryService.sumInvoiceAmount(paidSales);
        BigDecimal cost = dashboardKpiService.estimateSalesCost(paidSales, productById, stockByProductId);
        return revenue.subtract(cost);
    }

    private MonthWindow monthWindow(LocalDateTime reference) {
        LocalDateTime start = reference.withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime end = start.plusMonths(1);
        return new MonthWindow(start, end);
    }

    private boolean isInWindow(LocalDateTime value, MonthWindow monthWindow) {
        return value != null && !value.isBefore(monthWindow.start()) && value.isBefore(monthWindow.end());
    }

    private OptimizationRuntimeSettings loadRuntimeSettings() {
        DashboardOptimizationSettingsJpa settings = dashboardOptimizationSettingsService.getOrCreateDefault();

        double w0 = sanitizePositive(settings.getDemandWeightM0(), WEIGHT_M0.doubleValue());
        double w1 = sanitizePositive(settings.getDemandWeightM1(), WEIGHT_M1.doubleValue());
        double w2 = sanitizePositive(settings.getDemandWeightM2(), WEIGHT_M2.doubleValue());

        double totalWeight = w0 + w1 + w2;
        if (totalWeight <= 0d) { w0 = WEIGHT_M0.doubleValue(); w1 = WEIGHT_M1.doubleValue(); w2 = WEIGHT_M2.doubleValue(); totalWeight = w0 + w1 + w2; }

        double demandSafety = sanitizePositive(settings.getDemandSafetyFactor(), DEMAND_SAFETY_FACTOR.doubleValue());
        double operationalCapacityFactor = sanitizePositive(settings.getOperationalCapacityFactor(), OPERATIONAL_CAPACITY_FACTOR.doubleValue());
        double procurementBudgetFactor = sanitizePositive(settings.getProcurementBudgetFactor(), PROCUREMENT_BUDGET_FACTOR.doubleValue());
        double categoryCapacityFactor = sanitizePositive(settings.getCategoryCapacityFactor(), CATEGORY_CAPACITY_FACTOR.doubleValue());
        int maxIterations = sanitizeIterations(settings.getMaxOptimizationIterations(), MAX_OPTIMIZATION_ITERATIONS);

        return new OptimizationRuntimeSettings(
                w0 / totalWeight, w1 / totalWeight, w2 / totalWeight,
                demandSafety, operationalCapacityFactor, procurementBudgetFactor,
                categoryCapacityFactor, maxIterations);
    }

    private double sanitizePositive(Double value, double fallback) {
        if (value == null || Double.isNaN(value) || Double.isInfinite(value) || value <= 0d) return fallback;
        return value;
    }

    private int sanitizeIterations(Integer value, int fallback) {
        if (value == null || value < 50) return fallback;
        return value;
    }

    private double safePercentChange(double current, double previous) {
        if (Math.abs(previous) < 0.0000001d) return Math.abs(current) < 0.0000001d ? 0d : 100d;
        return ((current - previous) / previous) * 100d;
    }

    private Double roundPercent(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) return 0d;
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private BigDecimal scaleMoney(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return value.setScale(2, RoundingMode.HALF_UP);
    }
}
