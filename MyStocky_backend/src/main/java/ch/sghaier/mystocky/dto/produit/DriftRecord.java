package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;

public record DriftRecord(
        String productId,
        String sku,
        String locationCode,
        String baseUnit,
        BigDecimal expected,
        BigDecimal actual,
        BigDecimal delta
) {}
