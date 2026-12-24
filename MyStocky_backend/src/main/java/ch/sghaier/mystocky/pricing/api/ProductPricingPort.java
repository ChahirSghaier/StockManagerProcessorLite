package ch.sghaier.mystocky.pricing.api;

import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;

import java.math.BigDecimal;
import java.util.Map;

public interface ProductPricingPort {
    ProductPricing findByProductId(ProductId id);
    ProductPricing save(ProductId id, ProductPricing pricing, Unit baseUnit);
    Map<Unit, BigDecimal> configuredSalePrices(ProductId id);
    Map<Unit, BigDecimal> configuredPurchasePrices(ProductId id);
}
