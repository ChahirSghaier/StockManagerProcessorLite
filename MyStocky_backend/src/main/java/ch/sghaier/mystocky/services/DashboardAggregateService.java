package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.dto.dashboard.DashboardAggregateResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.StockAlertItemDTO;
import ch.sghaier.mystocky.dto.dashboard.TopSellingProductDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class DashboardAggregateService {

    private static final int SCALE = 2;

    private final IDashboardService dashboardService;
    private final ProductAnalyticsQueryService productAnalyticsQueryService;
    private final JpaProductRepository productRepo;
    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaProductDailySalesFactRepository salesFactRepo;

    public DashboardAggregateResponse getAggregate(String period) {
        return buildAggregate(period);
    }

    private DashboardAggregateResponse buildAggregate(String period) {
        int days = resolveDays(period);

        DashboardResponse dashboard = dashboardService.getDashboardData();
        List<TopSellingProductDTO> topProducts = getTopSellingSafe(days);
        List<StockAlertItemDTO> stockAlerts = buildStockAlerts();
        List<DashboardAggregateResponse.DailyRevenuePoint> revenueChart = buildRevenueChart(days);

        long totalProducts = 0;
        long totalStockValue = 0;
        if (dashboard != null && dashboard.getStatistics() != null) {
            totalProducts = dashboard.getStatistics().getTotalProducts() != null
                    ? dashboard.getStatistics().getTotalProducts() : 0;
            totalStockValue = dashboard.getStatistics().getTotalStockValue() != null
                    ? dashboard.getStatistics().getTotalStockValue().longValue() : 0;
        }

        return DashboardAggregateResponse.builder()
                .dashboard(dashboard)
                .topSellingProducts(topProducts)
                .stockAlerts(stockAlerts)
                .revenueChart(revenueChart)
                .totalProducts(totalProducts)
                .totalStockValue(totalStockValue)
                .build();
    }

    private static int resolveDays(String period) {
        if (period == null || period.isBlank()) {
            return 30;
        }
        return switch (period.toLowerCase()) {
            case "today" -> 1;
            case "week" -> 7;
            case "month" -> 30;
            case "quarter" -> 90;
            default -> 30;
        };
    }

    private List<TopSellingProductDTO> getTopSellingSafe(int days) {
        try {
            return productAnalyticsQueryService.getTopSelling(5, days);
        } catch (Exception e) {
            log.warn("Failed to load top selling products: {}", e.getMessage());
            return Collections.emptyList();
        }
    }

    private List<StockAlertItemDTO> buildStockAlerts() {
        try {
            Set<String> alertProductIds = new HashSet<>();

            List<ProductJpa> ruptureProducts = productRepo.findByRupture();
            for (ProductJpa p : ruptureProducts) {
                if (p != null && p.getId() != null) {
                    alertProductIds.add(p.getId());
                }
            }

            List<ProductJpa> allActive = productRepo.findByActifTrue();
            if (!allActive.isEmpty()) {
                List<String> allIds = allActive.stream().map(ProductJpa::getId).collect(Collectors.toList());
                List<StockBalanceJpa> allBalances = stockBalanceRepo.findByProduct_IdIn(allIds);
                Map<String, Double> stockSum = new HashMap<>();
                for (StockBalanceJpa b : allBalances) {
                    if (b.getProduct() == null) continue;
                    String pid = b.getProduct().getId();
                    double qty = b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0d;
                    stockSum.merge(pid, qty, Double::sum);
                }
                for (Map.Entry<String, Double> entry : stockSum.entrySet()) {
                    if (entry.getValue() <= 0) {
                        alertProductIds.add(entry.getKey());
                    }
                }
            }

            Map<String, ProductJpa> productById = allActive.stream()
                    .filter(p -> p.getId() != null)
                    .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

            List<StockAlertItemDTO> alerts = new ArrayList<>();
            for (String pid : alertProductIds) {
                ProductJpa product = productById.get(pid);
                Double stock = stockBalanceRepo.aggregateStockByProductId(pid);
                alerts.add(StockAlertItemDTO.builder()
                        .productId(pid)
                        .productName(product != null ? product.getNom() : "Unknown")
                        .sku(product != null ? product.getSku() : "")
                        .currentStock(BigDecimal.valueOf(stock != null ? stock : 0d).setScale(SCALE, RoundingMode.HALF_UP))
                        .alertThreshold(BigDecimal.ZERO)
                        .status("OUT_OF_STOCK")
                        .build());
            }

            alerts.sort(Comparator.comparing(StockAlertItemDTO::getProductName));
            return alerts;
        } catch (Exception e) {
            log.warn("Failed to build stock alerts: {}", e.getMessage());
            return Collections.emptyList();
        }
    }

    private List<DashboardAggregateResponse.DailyRevenuePoint> buildRevenueChart(int days) {
        try {
            LocalDate from = LocalDate.now().minusDays(days);
            List<Object[]> rows = salesFactRepo.aggregateDailyRevenue(from);
            return rows.stream()
                    .map(row -> {
                        LocalDate day = row[0] instanceof LocalDate ? (LocalDate) row[0] : LocalDate.now();
                        double total = row[1] != null ? ((Number) row[1]).doubleValue() : 0.0;
                        return DashboardAggregateResponse.DailyRevenuePoint.builder()
                                .date(day.toString())
                                .value(BigDecimal.valueOf(total).setScale(SCALE, RoundingMode.HALF_UP))
                                .build();
                    })
                    .collect(Collectors.toList());
        } catch (Exception e) {
            log.warn("Failed to build revenue chart: {}", e.getMessage());
            return Collections.emptyList();
        }
    }
}
