package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.StockBalancePerLocationResponse;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import ch.sghaier.mystocky.dto.produit.StockBalanceSummaryResponse;
import ch.sghaier.mystocky.dto.produit.StockBalanceEntryResponse;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@ReadDomain(ReadDomainType.OPERATIONAL)
public class StockBalanceQueryService {

    private final JpaStockBalanceRepository stockBalanceRepo;

    @Transactional(readOnly = true)
    public StockBalanceSummaryResponse getSummary() {
        List<StockBalanceJpa> all = stockBalanceRepo.findAll();

        long totalBalances = all.size();
        long totalProducts = all.stream()
                .map(StockBalanceJpa::getProductId)
                .distinct()
                .count();
        long locationsCount = all.stream()
                .map(StockBalanceJpa::getLocationCode)
                .distinct()
                .count();

        BigDecimal totalQuantity = all.stream()
                .map(b -> BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new StockBalanceSummaryResponse(totalQuantity, totalProducts, locationsCount, totalBalances);
    }

    @Transactional(readOnly = true)
    public List<StockBalancePerLocationResponse> getPerLocationSummary() {
        Map<String, LocationAggregation> aggMap = new LinkedHashMap<>();

        for (StockBalanceJpa b : stockBalanceRepo.findAll()) {
            String loc = b.getLocationCode();
            LocationAggregation agg = aggMap.computeIfAbsent(loc, k -> new LocationAggregation());
            agg.setId(loc);
            agg.setTotalQuantity(agg.getTotalQuantity() != null
                    ? agg.getTotalQuantity().add(BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                    : BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0));
            agg.setProductCount(agg.getProductCount() + 1);
            if (b.getLastMovementTimestamp() != null
                    && (agg.getLastMovement() == null || b.getLastMovementTimestamp().isAfter(agg.getLastMovement()))) {
                agg.setLastMovement(b.getLastMovementTimestamp());
            }
        }

        return aggMap.values().stream()
                .map(a -> new StockBalancePerLocationResponse(
                        a.getId(),
                        a.getTotalQuantity() != null ? a.getTotalQuantity() : BigDecimal.ZERO,
                        a.getProductCount(),
                        a.getLastMovement()
                ))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<StockBalanceEntryResponse> findByProductId(String productId) {
        return stockBalanceRepo.findByProduct_Id(productId).stream()
                .map(StockBalanceEntryResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<StockBalanceEntryResponse> findByLocationCode(String locationCode) {
        return stockBalanceRepo.findByLocationCode(locationCode).stream()
                .map(StockBalanceEntryResponse::from)
                .toList();
    }

    private static class LocationAggregation {
        private String id;
        private BigDecimal totalQuantity = BigDecimal.ZERO;
        private int productCount = 0;
        private LocalDateTime lastMovement;

        public String getId() { return id; }
        public BigDecimal getTotalQuantity() { return totalQuantity; }
        public int getProductCount() { return productCount; }
        public LocalDateTime getLastMovement() { return lastMovement; }
        public void setId(String id) { this.id = id; }
        public void setTotalQuantity(BigDecimal totalQuantity) { this.totalQuantity = totalQuantity; }
        public void setProductCount(int productCount) { this.productCount = productCount; }
        public void setLastMovement(LocalDateTime lastMovement) { this.lastMovement = lastMovement; }
    }
}
