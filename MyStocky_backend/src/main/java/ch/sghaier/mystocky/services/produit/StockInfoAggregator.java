package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitThresholdJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.ProductUnitThresholdRepository;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@ReadDomain(ReadDomainType.OPERATIONAL)
public class StockInfoAggregator {

    private final JpaStockBalanceRepository stockBalanceRepository;
    private final ProductUnitThresholdRepository thresholdRepository;

    public Map<String, StockInfo> buildStockForProduct(ProductJpa jpa) {
        return buildStockForProduct(jpa != null ? jpa.getId() : null);
    }

    public Map<String, StockInfo> buildStockForProduct(String productId) {
        if (productId == null) return new LinkedHashMap<>();

        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_Id(productId);
        List<ProductUnitThresholdJpa> thresholds = thresholdRepository.findByProduct_Id(productId);

        Map<String, List<StockBalanceJpa>> byUnit = groupByUnit(balances);
        Map<String, ProductUnitThresholdJpa> thresholdByUnit = new LinkedHashMap<>();
        for (ProductUnitThresholdJpa t : thresholds) {
            thresholdByUnit.put(t.getUnit(), t);
        }

        Map<String, StockInfo> result = new LinkedHashMap<>();

        for (Map.Entry<String, List<StockBalanceJpa>> entry : byUnit.entrySet()) {
            String unit = entry.getKey();
            List<StockBalanceJpa> unitBalances = entry.getValue();

            BigDecimal totalQty = BigDecimal.ZERO;
            Map<String, BigDecimal> locDist = new LinkedHashMap<>();
            LocalDateTime lastUpdate = null;

            for (StockBalanceJpa b : unitBalances) {
                BigDecimal qty = BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0);
                totalQty = totalQty.add(qty);
                locDist.put(b.getLocationCode(), qty);
                if (b.getLastMovementTimestamp() != null &&
                        (lastUpdate == null || b.getLastMovementTimestamp().isAfter(lastUpdate))) {
                    lastUpdate = b.getLastMovementTimestamp();
                }
            }

            String primaryLocation = locDist.entrySet().stream()
                    .max(Map.Entry.comparingByValue())
                    .map(Map.Entry::getKey)
                    .orElse(null);

            ProductUnitThresholdJpa threshold = thresholdByUnit.get(unit);
            StockInfo.StockInfoBuilder builder = StockInfo.builder()
                    .unite(unit)
                    .quantiteActuelle(totalQty)
                    .localisation(primaryLocation)
                    .quantitesParLocalisation(locDist)
                    .lastUpdate(lastUpdate);
            if (threshold != null) {
                builder.quantiteMin(threshold.getQuantiteMin())
                        .quantiteMax(threshold.getQuantiteMax())
                        .notes(threshold.getNotes());
            }
            result.put(unit, builder.build());
        }

        return result;
    }

    private static Map<String, List<StockBalanceJpa>> groupByUnit(List<StockBalanceJpa> balances) {
        Map<String, List<StockBalanceJpa>> byUnit = new LinkedHashMap<>();
        for (StockBalanceJpa b : balances) {
            String unit = b.getBaseUnit() != null ? b.getBaseUnit() : "piece";
            byUnit.computeIfAbsent(unit, k -> new java.util.ArrayList<>()).add(b);
        }
        return byUnit;
    }
}
