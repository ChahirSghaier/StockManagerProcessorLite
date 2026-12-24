package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.inventory.domain.vo.StockKey;
import ch.sghaier.mystocky.inventory.internal.StockItemProjection;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import ch.sghaier.mystocky.inventory.internal.StockProjectionService;
import ch.sghaier.mystocky.dto.dashboard.StockHealthDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
@ReadDomain(ReadDomainType.OPERATIONAL)
public class DashboardStockHealthService {

    private static final int MAX_DASHBOARD_PRODUCTS = 5000;
    private static final double LOW_STOCK_THRESHOLD = 10.0;

    private final JpaProductRepository jpaProductRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final StockProjectionService stockProjectionService;

    @Value("${inventory.read.strategy:LEGACY}")
    private String readStrategy;

    public StockHealthDTO getStockHealth() {
        log.info("Stock health chart requested");

        List<ProductJpa> allProducts = loadActiveProductJpas();
        Map<String, Double> stockByProductId = loadStockQuantities(allProducts);

        int totalProducts = allProducts.size();
        int healthyStockCount = 0;
        int lowStockCount = 0;
        int outOfStockCount = 0;
        int dormantStockCount = 0;

        for (ProductJpa product : allProducts) {
            double stockQty = stockByProductId.getOrDefault(product.getId(), 0d);

            if (stockQty <= 0) {
                outOfStockCount++;
            } else if (stockQty < LOW_STOCK_THRESHOLD) {
                lowStockCount++;
            } else {
                healthyStockCount++;
            }
        }

        double healthyPercent = safePercent(healthyStockCount, totalProducts);
        double lowPercent = safePercent(lowStockCount, totalProducts);
        double outOfStockPercent = safePercent(outOfStockCount, totalProducts);
        double dormantPercent = safePercent(dormantStockCount, totalProducts);

        List<StockHealthDTO.StockHealthSegment> segments = List.of(
                StockHealthDTO.StockHealthSegment.builder()
                        .label("Stock sain")
                        .count(healthyStockCount)
                        .percent(roundPercent(healthyPercent))
                        .color("#22c55e")
                        .build(),
                StockHealthDTO.StockHealthSegment.builder()
                        .label("Stock faible")
                        .count(lowStockCount)
                        .percent(roundPercent(lowPercent))
                        .color("#f59e0b")
                        .build(),
                StockHealthDTO.StockHealthSegment.builder()
                        .label("Stock dormant")
                        .count(dormantStockCount)
                        .percent(roundPercent(dormantPercent))
                        .color("#8b5cf6")
                        .build(),
                StockHealthDTO.StockHealthSegment.builder()
                        .label("Rupture")
                        .count(outOfStockCount)
                        .percent(roundPercent(outOfStockPercent))
                        .color("#ef4444")
                        .build()
        );

        return StockHealthDTO.builder()
                .totalProducts(totalProducts)
                .healthyStockCount(healthyStockCount)
                .lowStockCount(lowStockCount)
                .outOfStockCount(outOfStockCount)
                .dormantStockCount(dormantStockCount)
                .healthyStockPercent(roundPercent(healthyPercent))
                .lowStockPercent(roundPercent(lowPercent))
                .outOfStockPercent(roundPercent(outOfStockPercent))
                .dormantStockPercent(roundPercent(dormantPercent))
                .segments(segments)
                .build();
    }

    private double safePercent(int count, int total) {
        return total == 0 ? 0d : (100d * count / total);
    }

    private Double roundPercent(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) {
            return 0d;
        }
        return BigDecimal.valueOf(value)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private List<ProductJpa> loadActiveProductJpas() {
        return jpaProductRepository.findDashboardWindow(
                PageRequest.of(0, MAX_DASHBOARD_PRODUCTS,
                        Sort.by(Sort.Direction.DESC, "dateModification", "dateCreation"))
        ).getContent().stream()
                .filter(p -> p.getActif() != null && p.getActif())
                .toList();
    }

    private Map<String, Double> loadStockQuantities(List<ProductJpa> products) {
        if (products.isEmpty()) return Map.of();
        StockProjectionService.ReadStrategy strategy;
        try { strategy = stockProjectionService.currentStrategy(); }
        catch (Exception e) { strategy = StockProjectionService.ReadStrategy.LEGACY; }

        return switch (strategy) {
            case PROJECTION -> loadFromProjection(products);
            case HYBRID -> loadHybrid(products);
            case LEGACY -> loadFromLegacy(products);
        };
    }

    private Map<String, Double> loadFromProjection(List<ProductJpa> products) {
        Set<String> ids = products.stream().map(ProductJpa::getId).collect(Collectors.toSet());
        Map<StockKey, StockItemProjection> fullStock = stockProjectionService.computeStockForProducts(ids);
        Map<String, Double> stockMap = new HashMap<>();
        for (Map.Entry<StockKey, StockItemProjection> e : fullStock.entrySet()) {
            stockMap.merge(e.getKey().productId(), e.getValue().quantity(), Double::sum);
        }
        for (ProductJpa p : products) {
            stockMap.putIfAbsent(p.getId(), 0.0);
        }
        return stockMap;
    }

    private Map<String, Double> loadHybrid(List<ProductJpa> products) {
        Map<String, Double> legacyMap = loadFromLegacy(products);
        Map<String, Double> projectionMap = loadFromProjection(products);
        for (String pid : legacyMap.keySet()) {
            double legacy = legacyMap.getOrDefault(pid, 0.0);
            double projection = projectionMap.getOrDefault(pid, 0.0);
            if (Math.abs(legacy - projection) > 0.001) {
                log.warn("[STOCK_AUDIT] Dashboard HYBRID drift: productId={} legacyBalance={} projection={}",
                    pid, legacy, projection);
            }
        }
        return projectionMap;
    }

    private Map<String, Double> loadFromLegacy(List<ProductJpa> products) {
        List<String> ids = products.stream().map(ProductJpa::getId).toList();
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_IdIn(ids);
        Map<String, Double> stockMap = new HashMap<>();
        for (StockBalanceJpa b : balances) {
            if (b.getProduct() == null) continue;
            String pid = b.getProduct().getId();
            double qty = b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0d;
            stockMap.merge(pid, qty, Double::sum);
        }
        return stockMap;
    }

}
