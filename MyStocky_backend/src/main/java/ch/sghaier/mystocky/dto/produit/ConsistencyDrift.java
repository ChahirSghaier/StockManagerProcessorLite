package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;

public record ConsistencyDrift(
        String productId,
        String sku,
        String locationCode,
        String unit,
        BigDecimal currentQuantity,
        BigDecimal expectedQuantity,
        BigDecimal delta
) {}
