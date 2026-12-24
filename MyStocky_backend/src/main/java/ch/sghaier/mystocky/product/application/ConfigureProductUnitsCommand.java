package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.ProductId;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public record ConfigureProductUnitsCommand(
        ProductId productId,
        String baseUnit,
        List<PackagingRelation> relations,
        Map<String, BigDecimal> salePrices,
        Map<String, BigDecimal> purchasePrices,
        boolean qualifyLegacyPrices,
        String userId
) {
    public ConfigureProductUnitsCommand {
        if (productId == null) throw new IllegalArgumentException("ProductId is required");
        relations = relations == null ? List.of() : List.copyOf(relations);
        salePrices = salePrices == null ? Map.of() : new LinkedHashMap<>(salePrices);
        purchasePrices = purchasePrices == null ? Map.of() : new LinkedHashMap<>(purchasePrices);
    }
}
