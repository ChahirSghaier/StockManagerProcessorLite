package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.DemandForecastDTO;
import ch.sghaier.mystocky.domain.entity.ProductDailySalesFactJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class ProductSalesFactQueryService {

    private static final int SCALE = 3;
    private static final BigDecimal WEIGHT_M0 = new BigDecimal("0.50");
    private static final BigDecimal WEIGHT_M1 = new BigDecimal("0.30");
    private static final BigDecimal WEIGHT_M2 = new BigDecimal("0.20");
    private static final int FORECAST_LOOKBACK_DAYS = 90;

    private final JpaProductDailySalesFactRepository productSalesFactRepo;

    public ProductSalesFactQueryService(JpaProductDailySalesFactRepository productSalesFactRepo) {
        this.productSalesFactRepo = productSalesFactRepo;
    }

    @Cacheable("productSalesFacts")
    public DemandForecastDTO getDemandForecast() {
        LocalDate today = LocalDate.now();
        LocalDate threeMonthsAgo = today.minusMonths(3).withDayOfMonth(1);
        List<ProductDailySalesFactJpa> facts = productSalesFactRepo.findByFactDateBetween(threeMonthsAgo, today);

        Map<String, Map<YearMonth, BigDecimal>> salesByProductAndMonth = new HashMap<>();
        for (ProductDailySalesFactJpa fact : facts) {
            YearMonth ym = YearMonth.from(fact.getFactDate());
            salesByProductAndMonth
                    .computeIfAbsent(fact.getProductId(), k -> new HashMap<>())
                    .merge(ym, BigDecimal.valueOf(fact.getQtySold() != null ? fact.getQtySold() : 0.0), BigDecimal::add);
        }

        YearMonth currentMonth = YearMonth.from(today);
        Map<String, BigDecimal> forecast = new HashMap<>();
        for (Map.Entry<String, Map<YearMonth, BigDecimal>> entry : salesByProductAndMonth.entrySet()) {
            Map<YearMonth, BigDecimal> monthData = entry.getValue();
            BigDecimal m0 = monthData.getOrDefault(currentMonth, BigDecimal.ZERO);
            BigDecimal m1 = monthData.getOrDefault(currentMonth.minusMonths(1), BigDecimal.ZERO);
            BigDecimal m2 = monthData.getOrDefault(currentMonth.minusMonths(2), BigDecimal.ZERO);
            BigDecimal estimate = m0.multiply(WEIGHT_M0).add(m1.multiply(WEIGHT_M1)).add(m2.multiply(WEIGHT_M2));
            if (estimate.compareTo(BigDecimal.ZERO) > 0) {
                forecast.put(entry.getKey(), estimate.setScale(SCALE, RoundingMode.HALF_UP));
            }
        }

        YearMonth targetMonth = currentMonth.minusMonths(1);
        Map<String, BigDecimal> backtestForecast = new HashMap<>();
        for (Map.Entry<String, Map<YearMonth, BigDecimal>> entry : salesByProductAndMonth.entrySet()) {
            Map<YearMonth, BigDecimal> monthData = entry.getValue();
            BigDecimal m0b = monthData.getOrDefault(targetMonth, BigDecimal.ZERO);
            BigDecimal m1b = monthData.getOrDefault(targetMonth.minusMonths(1), BigDecimal.ZERO);
            BigDecimal m2b = monthData.getOrDefault(targetMonth.minusMonths(2), BigDecimal.ZERO);
            BigDecimal estimate = m0b.multiply(WEIGHT_M0).add(m1b.multiply(WEIGHT_M1)).add(m2b.multiply(WEIGHT_M2));
            if (estimate.compareTo(BigDecimal.ZERO) > 0) {
                backtestForecast.put(entry.getKey(), estimate);
            }
        }

        Map<String, BigDecimal> actual = new HashMap<>();
        for (Map.Entry<String, Map<YearMonth, BigDecimal>> entry : salesByProductAndMonth.entrySet()) {
            BigDecimal qty = entry.getValue().getOrDefault(targetMonth, BigDecimal.ZERO);
            if (qty.compareTo(BigDecimal.ZERO) > 0) {
                actual.put(entry.getKey(), qty);
            }
        }

        BigDecimal errorSum = BigDecimal.ZERO;
        int sampleSize = 0;
        for (Map.Entry<String, BigDecimal> entry : actual.entrySet()) {
            BigDecimal forecastQty = backtestForecast.getOrDefault(entry.getKey(), BigDecimal.ZERO);
            if (forecastQty.compareTo(BigDecimal.ZERO) <= 0) continue;
            BigDecimal error = entry.getValue().subtract(forecastQty).abs();
            BigDecimal errorPct = error.divide(entry.getValue(), 10, RoundingMode.HALF_UP).multiply(BigDecimal.valueOf(100));
            errorSum = errorSum.add(errorPct);
            sampleSize++;
        }

        double mape = sampleSize > 0 ? errorSum.divide(BigDecimal.valueOf(sampleSize), 10, RoundingMode.HALF_UP).doubleValue() : 0d;
        double accuracy = sampleSize > 0 ? 100d - mape : 0d;

        return new DemandForecastDTO(forecast, mape, accuracy, sampleSize);
    }

    public BigDecimal estimateRevenueForecast(Map<String, BigDecimal> demandForecast) {
        if (demandForecast == null || demandForecast.isEmpty()) return BigDecimal.ZERO;

        LocalDate from = LocalDate.now().minusDays(FORECAST_LOOKBACK_DAYS);
        List<Object[]> profitabilityData = productSalesFactRepo.aggregateProfitability(from);

        Map<String, BigDecimal> avgRevenuePerUnit = new HashMap<>();
        for (Object[] row : profitabilityData) {
            String productId = (String) row[0];
            BigDecimal qtySold = row[1] != null ? BigDecimal.valueOf((Double) row[1]) : BigDecimal.ZERO;
            BigDecimal revenueTtc = row[2] != null ? BigDecimal.valueOf((Double) row[2]) : BigDecimal.ZERO;
            if (qtySold.compareTo(BigDecimal.ZERO) > 0) {
                avgRevenuePerUnit.put(productId, revenueTtc.divide(qtySold, SCALE, RoundingMode.HALF_UP));
            }
        }

        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<String, BigDecimal> entry : demandForecast.entrySet()) {
            BigDecimal avgUnit = avgRevenuePerUnit.getOrDefault(entry.getKey(), BigDecimal.ZERO);
            if (avgUnit.compareTo(BigDecimal.ZERO) > 0) {
                total = total.add(entry.getValue().multiply(avgUnit));
            }
        }
        return total;
    }

    public BigDecimal estimateProfitForecast(Map<String, BigDecimal> demandForecast) {
        if (demandForecast == null || demandForecast.isEmpty()) return BigDecimal.ZERO;

        LocalDate from = LocalDate.now().minusDays(FORECAST_LOOKBACK_DAYS);
        List<Object[]> profitabilityData = productSalesFactRepo.aggregateProfitability(from);

        Map<String, BigDecimal> avgProfitPerUnit = new HashMap<>();
        for (Object[] row : profitabilityData) {
            String productId = (String) row[0];
            BigDecimal qtySold = row[1] != null ? BigDecimal.valueOf((Double) row[1]) : BigDecimal.ZERO;
            BigDecimal grossProfitHt = row[5] != null ? BigDecimal.valueOf((Double) row[5]) : BigDecimal.ZERO;
            if (qtySold.compareTo(BigDecimal.ZERO) > 0) {
                avgProfitPerUnit.put(productId, grossProfitHt.divide(qtySold, SCALE, RoundingMode.HALF_UP));
            }
        }

        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<String, BigDecimal> entry : demandForecast.entrySet()) {
            BigDecimal avgUnit = avgProfitPerUnit.getOrDefault(entry.getKey(), BigDecimal.ZERO);
            if (avgUnit.compareTo(BigDecimal.ZERO) > 0) {
                total = total.add(entry.getValue().multiply(avgUnit));
            }
        }
        return total;
    }
}
