package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.pricing.domain.PricingChange;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;

import java.util.LinkedHashMap;
import java.util.Map;

public record UpdateProductCommand(
        ProductId productId,
        ProductIdentity identity,
        Map<String, Object> attributes,
        Map<String, ?> stock,
        PricingChange pricingChange,
        String userId
) {
    public UpdateProductCommand {
        if (productId == null) throw new IllegalArgumentException("ProductId is required");
        attributes = attributes == null ? null : new LinkedHashMap<>(attributes);
        stock = stock == null ? null : new LinkedHashMap<>(stock);
    }
}
