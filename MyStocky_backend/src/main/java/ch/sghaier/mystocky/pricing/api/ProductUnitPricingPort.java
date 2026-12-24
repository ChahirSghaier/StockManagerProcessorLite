package ch.sghaier.mystocky.pricing.api;

import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.ProductUnitPricing;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;

import java.util.Map;
import java.util.Optional;

/** Persistence boundary for versioned additional unit prices. */
public interface ProductUnitPricingPort {
    record Snapshot(int schemaVersion, int productPricingSchemaVersion, String baseUnit,
                    Currency currency, Map<Unit, Money> salePrices,
                    Map<Unit, Money> purchasePrices) {
        public Snapshot {
            if ((schemaVersion != 1 && schemaVersion != 2)
                    || (productPricingSchemaVersion != 1 && productPricingSchemaVersion != 2)) {
                throw new IllegalArgumentException("Unsupported unit pricing schema version: " + schemaVersion);
            }
            salePrices = salePrices == null ? Map.of() : Map.copyOf(salePrices);
            purchasePrices = purchasePrices == null ? Map.of() : Map.copyOf(purchasePrices);
            if (baseUnit == null || baseUnit.isBlank()) throw new IllegalArgumentException("Product base unit is required");
            if (schemaVersion == 1 && (!salePrices.isEmpty() || !purchasePrices.isEmpty())) {
                throw new IllegalArgumentException("Legacy unit prices are not qualified Money v2 values");
            }
        }
    }

    Optional<Snapshot> findByProductId(ProductId productId);

    void replaceV2(ProductId productId, ProductUnitPricing pricing);
}
