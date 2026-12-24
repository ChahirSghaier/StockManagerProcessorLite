package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.product.domain.Unit;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/** Qualified additional unit prices. Base-unit references remain in Money v2 product pricing. */
public record ProductUnitPricing(
        Currency currency,
        Map<Unit, Money> salePrices,
        Map<Unit, Money> purchasePrices
) {
    public ProductUnitPricing {
        Objects.requireNonNull(currency, "currency is required");
        salePrices = immutableValidated(salePrices, currency, PriceBasis.TTC, "sale");
        purchasePrices = immutableValidated(purchasePrices, currency, PriceBasis.HT, "purchase");
    }

    private static Map<Unit, Money> immutableValidated(Map<Unit, Money> source, Currency currency,
                                                       PriceBasis expectedBasis, String family) {
        if (source == null || source.isEmpty()) return Map.of();
        Map<Unit, Money> result = new LinkedHashMap<>();
        source.forEach((unit, money) -> {
            Objects.requireNonNull(unit, family + " unit is required");
            Objects.requireNonNull(money, family + " money is required");
            if (!currency.equals(money.currency())) {
                throw new IllegalArgumentException("Unit price currency must match ProductJpa.devise");
            }
            if (money.priceBasis() != expectedBasis) {
                throw new IllegalArgumentException("Unit " + family + " price basis must be " + expectedBasis);
            }
            if (money.amount().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Unit prices cannot be negative");
            }
            if (result.put(unit, money) != null) {
                throw new IllegalArgumentException("Duplicate normalized unit price: " + unit.code());
            }
        });
        return Map.copyOf(result);
    }
}
