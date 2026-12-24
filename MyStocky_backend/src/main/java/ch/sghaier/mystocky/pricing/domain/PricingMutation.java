package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.product.domain.Unit;

import java.util.Map;
import java.util.Objects;

/** Domain intent for one product-pricing mutation; not wired to operational writers in P2.3a. */
public record PricingMutation(
        PriceMutation<Money> purchasePrice,
        PriceMutation<Money> baseSalePrice,
        Map<Unit, PriceMutation<Money>> configuredPurchasePrices,
        Map<Unit, PriceMutation<Money>> configuredSalePrices
) {
    public PricingMutation {
        purchasePrice = purchasePrice == null ? PriceMutation.keep() : purchasePrice;
        baseSalePrice = baseSalePrice == null ? PriceMutation.keep() : baseSalePrice;
        configuredPurchasePrices = configuredPurchasePrices == null ? Map.of() : Map.copyOf(configuredPurchasePrices);
        configuredSalePrices = configuredSalePrices == null ? Map.of() : Map.copyOf(configuredSalePrices);
        configuredPurchasePrices.forEach((unit, mutation) -> {
            Objects.requireNonNull(unit, "Purchase price unit is required");
            Objects.requireNonNull(mutation, "Purchase price mutation is required");
        });
        configuredSalePrices.forEach((unit, mutation) -> {
            Objects.requireNonNull(unit, "Sale price unit is required");
            Objects.requireNonNull(mutation, "Sale price mutation is required");
        });
    }

    public boolean hasChanges() {
        return changes(purchasePrice) || changes(baseSalePrice)
                || configuredPurchasePrices.values().stream().anyMatch(PricingMutation::changes)
                || configuredSalePrices.values().stream().anyMatch(PricingMutation::changes);
    }

    private static boolean changes(PriceMutation<?> mutation) {
        return !(mutation instanceof PriceMutation.Keep<?>);
    }
}
