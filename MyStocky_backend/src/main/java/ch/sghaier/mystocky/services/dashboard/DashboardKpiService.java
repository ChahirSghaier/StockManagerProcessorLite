package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.dashboard.KpiIndicatifsDTO;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DashboardKpiService {

    private static final int SCALE_MONEY = 3;

    private final DashboardSalesQueryService dashboardSalesQueryService;
    private final DashboardStockQueryService dashboardStockQueryService;

    public KpiIndicatifsDTO buildKpiIndicatifs(
            List<ProductJpa> activeProducts,
            List<Facture> factures,
            Map<String, ProductJpa> productById,
            Map<String, BigDecimal> demandEstimate,
            Map<String, Double> stockByProductId,
            LocalDateTime now,
            OptimizationRuntimeSettings runtimeSettings
    ) {
        MonthWindow currentMonth = new MonthWindow(
                now.withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0),
                now.withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0).plusMonths(1));

        List<Facture> salesCreatedThisMonth = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoice)
                .filter(facture -> isInWindow(dashboardSalesQueryService.resolveInvoiceTimestamp(facture), currentMonth))
                .toList();

        List<Facture> paidSalesThisMonth = salesCreatedThisMonth.stream()
                .filter(facture -> facture.getStatut() == FactureStatus.PAYEE)
                .toList();

        BigDecimal revenueThisMonth = dashboardSalesQueryService.sumInvoiceAmountHt(paidSalesThisMonth);

        // R2.2-G: Calculate margin exclusively from historical cost snapshots
        BigDecimal valuatedRevenueHt = BigDecimal.ZERO;
        BigDecimal valuatedCostHt = BigDecimal.ZERO;
        int valuatedInvoicesCount = 0;
        int totalPaidInvoicesCount = paidSalesThisMonth.size();

        for (Facture f : paidSalesThisMonth) {
            if (f.getTotalCostHT() != null && f.getMontantHT() != null) {
                valuatedRevenueHt = valuatedRevenueHt.add(f.getMontantHT());
                valuatedCostHt = valuatedCostHt.add(f.getTotalCostHT());
                valuatedInvoicesCount++;
            }
        }

        Double grossMarginRate = null;
        if (valuatedInvoicesCount > 0 && valuatedRevenueHt.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal grossProfitThisMonth = valuatedRevenueHt.subtract(valuatedCostHt);
            grossMarginRate = ch.sghaier.mystocky.services.pricing.PricingDomainService.computeHistoricalMarginPct(grossProfitThisMonth, valuatedRevenueHt);
        }

        boolean isPartial = (totalPaidInvoicesCount > 0 && valuatedInvoicesCount > 0 && valuatedInvoicesCount < totalPaidInvoicesCount);

        int paidCount = paidSalesThisMonth.size();
        int totalCount = salesCreatedThisMonth.size();
        double paymentRate = totalCount == 0 ? 0d : (100d * paidCount / totalCount);

        BigDecimal averageTicket = paidCount == 0
                ? BigDecimal.ZERO
                : revenueThisMonth.divide(BigDecimal.valueOf(paidCount), SCALE_MONEY, RoundingMode.HALF_UP);

        BigDecimal estimatedRevenueNextMonth = estimateRevenueFromDemand(activeProducts, demandEstimate, stockByProductId);
        BigDecimal estimatedProfitNextMonth = estimateProfitFromDemand(activeProducts, demandEstimate, stockByProductId);

        Double stockCoverageDays = estimateStockCoverageDays(activeProducts, factures, productById, stockByProductId, now);
        ForecastBacktestResult backtest = computeDemandForecastBacktest(factures, now, runtimeSettings);

        return KpiIndicatifsDTO.builder()
                .grossMarginRatePercent(grossMarginRate != null ? roundPercent(grossMarginRate) : null)
                .marginValuatedCount(valuatedInvoicesCount)
                .marginTotalCount(totalPaidInvoicesCount)
                .marginDataPartial(isPartial)
                .paymentRatePercent(roundPercent(paymentRate))
                .averageTicketTtc(scaleMoney(averageTicket))
                .estimatedRevenueNextMonth(scaleMoney(estimatedRevenueNextMonth))
                .estimatedProfitNextMonth(scaleMoney(estimatedProfitNextMonth))
                .stockCoverageDays(roundPercent(stockCoverageDays))
                .demandForecastMapePercent(roundPercent(backtest.mapePercent()))
                .demandForecastAccuracyPercent(roundPercent(backtest.accuracyPercent()))
                .demandForecastSampleSize(backtest.sampleSize())
                .build();
    }

    public Map<String, BigDecimal> estimateDemandNextMonth(
            List<Facture> factures, LocalDateTime now, OptimizationRuntimeSettings runtimeSettings) {
        return estimateDemandFromReferenceMonth(factures, YearMonth.from(now), runtimeSettings);
    }

    public BigDecimal estimateSalesCost(
            List<Facture> salesInvoices, Map<String, ProductJpa> productById, Map<String, Double> stockByProductId) {
        return salesInvoices.stream()
                .map(facture -> estimateInvoiceCost(facture, productById, stockByProductId))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal estimateInvoiceCost(
            Facture facture, Map<String, ProductJpa> productById, Map<String, Double> stockByProductId) {
        BigDecimal totalCost = BigDecimal.ZERO;

        for (LigneFacture line : dashboardSalesQueryService.safeLines(facture)) {
            BigDecimal qty = dashboardSalesQueryService.toQuantity(line);
            if (qty.compareTo(BigDecimal.ZERO) <= 0) continue;

            BigDecimal salePrice = line != null && line.getPrixUnitaire() != null ? line.getPrixUnitaire() : BigDecimal.ZERO;
            ProductJpa product = line != null ? productById.get(normalize(line.getProduitId())) : null;
            BigDecimal purchasePrice = dashboardStockQueryService.resolveEffectiveUnitCost(product, salePrice);

            totalCost = totalCost.add(purchasePrice.multiply(qty));
        }

        return totalCost;
    }

    private Map<String, BigDecimal> estimateDemandFromReferenceMonth(
            List<Facture> factures, YearMonth referenceMonth, OptimizationRuntimeSettings runtimeSettings) {
        Map<String, BigDecimal[]> history = new HashMap<>();

        for (Facture facture : factures) {
            if (!dashboardSalesQueryService.isSalesInvoiceForDemand(facture)) continue;

            YearMonth invoiceMonth = YearMonth.from(dashboardSalesQueryService.resolveInvoiceBusinessDate(facture));
            int monthIndex = resolveMonthIndex(invoiceMonth, referenceMonth);
            if (monthIndex < 0 || monthIndex > 2) continue;

            for (LigneFacture line : dashboardSalesQueryService.safeLines(facture)) {
                String productId = normalize(line != null ? line.getProduitId() : null);
                BigDecimal qty = dashboardSalesQueryService.toQuantity(line);
                if (productId == null || qty.compareTo(BigDecimal.ZERO) <= 0) continue;

                BigDecimal[] buckets = history.computeIfAbsent(productId, ignored -> new BigDecimal[]{
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO});
                buckets[monthIndex] = buckets[monthIndex].add(qty);
            }
        }

        Map<String, BigDecimal> forecast = new HashMap<>();
        history.forEach((productId, buckets) -> {
            BigDecimal estimate = buckets[0].multiply(BigDecimal.valueOf(runtimeSettings.weightM0()))
                    .add(buckets[1].multiply(BigDecimal.valueOf(runtimeSettings.weightM1())))
                    .add(buckets[2].multiply(BigDecimal.valueOf(runtimeSettings.weightM2())));
            if (estimate.compareTo(BigDecimal.ZERO) > 0) {
                forecast.put(productId, estimate.setScale(SCALE_MONEY, RoundingMode.HALF_UP));
            }
        });

        return forecast;
    }

    private ForecastBacktestResult computeDemandForecastBacktest(
            List<Facture> factures, LocalDateTime now, OptimizationRuntimeSettings runtimeSettings) {
        YearMonth targetMonth = YearMonth.from(now).minusMonths(1);
        Map<String, BigDecimal> actual = extractSalesQuantitiesByMonth(factures, targetMonth);
        Map<String, BigDecimal> forecast = estimateDemandFromReferenceMonth(factures, targetMonth.minusMonths(1), runtimeSettings);

        BigDecimal errorPercentSum = BigDecimal.ZERO;
        int sampleSize = 0;

        for (Map.Entry<String, BigDecimal> entry : actual.entrySet()) {
            BigDecimal actualQty = entry.getValue();
            if (actualQty == null || actualQty.compareTo(BigDecimal.ZERO) <= 0) continue;

            BigDecimal forecastQty = forecast.getOrDefault(entry.getKey(), BigDecimal.ZERO);
            BigDecimal ape = forecastQty.subtract(actualQty).abs()
                    .divide(actualQty, MathContext.DECIMAL64)
                    .multiply(BigDecimal.valueOf(100));

            errorPercentSum = errorPercentSum.add(ape);
            sampleSize += 1;
        }

        if (sampleSize == 0) return new ForecastBacktestResult(0d, 0d, 0);

        double mape = errorPercentSum.divide(BigDecimal.valueOf(sampleSize), SCALE_MONEY, RoundingMode.HALF_UP).doubleValue();
        return new ForecastBacktestResult(mape, Math.max(0d, 100d - mape), sampleSize);
    }

    private Map<String, BigDecimal> extractSalesQuantitiesByMonth(List<Facture> factures, YearMonth targetMonth) {
        Map<String, BigDecimal> quantities = new HashMap<>();

        for (Facture facture : factures) {
            if (!dashboardSalesQueryService.isSalesInvoiceForDemand(facture)) continue;

            YearMonth month = YearMonth.from(dashboardSalesQueryService.resolveInvoiceBusinessDate(facture));
            if (!targetMonth.equals(month)) continue;

            for (LigneFacture line : dashboardSalesQueryService.safeLines(facture)) {
                String productId = normalize(line != null ? line.getProduitId() : null);
                BigDecimal qty = dashboardSalesQueryService.toQuantity(line);
                if (productId == null || qty.compareTo(BigDecimal.ZERO) <= 0) continue;
                quantities.merge(productId, qty, BigDecimal::add);
            }
        }

        return quantities;
    }

    private Double estimateStockCoverageDays(
            List<ProductJpa> activeProducts, List<Facture> factures,
            Map<String, ProductJpa> productById, Map<String, Double> stockByProductId, LocalDateTime now) {
        BigDecimal totalStockValue = dashboardStockQueryService.calculateTotalStockValue(activeProducts, stockByProductId);
        if (totalStockValue.compareTo(BigDecimal.ZERO) <= 0) return null;

        LocalDate start = now.toLocalDate().minusDays(30);

        List<Facture> windowFactures = factures.stream()
                .filter(dashboardSalesQueryService::isSalesInvoiceForDemand)
                .filter(facture -> {
                    LocalDateTime ts = dashboardSalesQueryService.resolveRevenueTimestamp(facture);
                    return ts != null && !ts.isBefore(start.atStartOfDay()) && !ts.isAfter(now);
                })
                .toList();

        BigDecimal costSoldLast30Days = windowFactures.stream()
                .map(facture -> estimateInvoiceCost(facture, productById, stockByProductId))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (costSoldLast30Days.compareTo(BigDecimal.ZERO) <= 0) return null;

        long distinctDays = windowFactures.stream()
                .map(f -> dashboardSalesQueryService.resolveRevenueTimestamp(f).toLocalDate())
                .distinct()
                .count();
        long window = Math.min(Math.max(distinctDays, 1), 30);

        BigDecimal averageDailyCost = costSoldLast30Days.divide(BigDecimal.valueOf(window), SCALE_MONEY, RoundingMode.HALF_UP);
        if (averageDailyCost.compareTo(BigDecimal.ZERO) <= 0) return null;

        return totalStockValue.divide(averageDailyCost, SCALE_MONEY, RoundingMode.HALF_UP).doubleValue();
    }

    private BigDecimal estimateRevenueFromDemand(
            List<ProductJpa> activeProducts, Map<String, BigDecimal> demandEstimate, Map<String, Double> stockByProductId) {
        return activeProducts.stream()
                .filter(product -> product != null && product.getId() != null)
                .map(product -> {
                    BigDecimal demand = demandEstimate.getOrDefault(product.getId(), BigDecimal.ZERO);
                    BigDecimal salePrice = dashboardStockQueryService.resolveSalePrice(product);
                    return demand.multiply(salePrice);
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private BigDecimal estimateProfitFromDemand(
            List<ProductJpa> activeProducts, Map<String, BigDecimal> demandEstimate, Map<String, Double> stockByProductId) {
        return activeProducts.stream()
                .filter(product -> product != null && product.getId() != null)
                .map(product -> {
                    BigDecimal demand = demandEstimate.getOrDefault(product.getId(), BigDecimal.ZERO);
                    BigDecimal margin = dashboardStockQueryService.resolveUnitMargin(product);
                    if (margin.compareTo(BigDecimal.ZERO) <= 0) return BigDecimal.ZERO;
                    return demand.multiply(margin);
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static boolean isInWindow(LocalDateTime value, MonthWindow monthWindow) {
        return value != null && !value.isBefore(monthWindow.start()) && value.isBefore(monthWindow.end());
    }

    private static int resolveMonthIndex(YearMonth candidate, YearMonth reference) {
        long diff = java.time.temporal.ChronoUnit.MONTHS.between(candidate, reference);
        if (diff < 0 || diff > 2) return -1;
        return (int) diff;
    }

    private static String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static double safeRatioPercent(BigDecimal numerator, BigDecimal denominator) {
        if (numerator == null || denominator == null || denominator.compareTo(BigDecimal.ZERO) <= 0) return 0d;
        return numerator.divide(denominator, MathContext.DECIMAL64).multiply(BigDecimal.valueOf(100)).doubleValue();
    }

    private static Double roundPercent(Double value) {
        if (value == null || Double.isNaN(value) || Double.isInfinite(value)) return value == null ? null : 0d;
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static BigDecimal scaleMoney(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private record ForecastBacktestResult(double mapePercent, double accuracyPercent, int sampleSize) {}
}
