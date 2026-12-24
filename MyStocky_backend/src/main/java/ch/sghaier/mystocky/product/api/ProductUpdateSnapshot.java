package ch.sghaier.mystocky.product.api;

import java.math.BigDecimal;

/** Persisted product values needed to authorize and validate an update request. */
public record ProductUpdateSnapshot(
        String sku,
        String name,
        String categoryId,
        String barcode,
        BigDecimal purchasePrice,
        BigDecimal salePrice,
        String currency,
        BigDecimal taxRate,
        Integer pricingSchemaVersion
) {
}
