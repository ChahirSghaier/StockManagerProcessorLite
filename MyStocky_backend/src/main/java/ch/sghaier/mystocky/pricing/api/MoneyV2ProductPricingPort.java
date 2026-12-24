package ch.sghaier.mystocky.pricing.api;

import ch.sghaier.mystocky.pricing.domain.PricingMutation;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.domain.ProductId;

import java.util.Optional;

/** Persistence boundary for operational Money v2 base pricing. */
public interface MoneyV2ProductPricingPort {
    /** Acquire the product pricing write lock inside the calling transaction before reading state. */
    void lockForPricingUpdate(ProductId productId);

    /** The product currency in the returned pricing must come from the canonical product.devise field. */
    Optional<Snapshot> findByProductId(ProductId productId);

    /**
     * Persist only fields selected by the command. KEEP must leave their stored columns and metadata
     * untouched, including legacy values whose fiscal basis is unknown.
     */
    void save(ProductId productId, PricingMutation mutation,
              ProductPricing updatedPricing, int expectedSchemaVersion);

    /** Legacy history is informational and must never be used as fallback for absent v2 prices. */
    record Snapshot(int pricingSchemaVersion, ProductPricing pricing, ProductPricing historicalLegacy) {
    }
}
