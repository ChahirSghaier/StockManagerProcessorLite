package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.product.domain.Unit;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ProductPricingTest {
    @Test
    void absentPriceRemainsAbsentWhileZeroIsAnExplicitMoneyValue() {
        ProductPricing absent = ProductPricing.legacy(null, null, null, Map.of(), Map.of(), null, false);
        ProductPricing updated = absent.apply(new PricingChange(null, BigDecimal.ZERO, null, null, null, null));

        assertTrue(updated.purchasePrice().isEmpty());
        assertEquals(0, updated.baseSalePrice().orElseThrow().amount().compareTo(BigDecimal.ZERO));
        assertEquals(Currency.UNKNOWN_CODE, updated.baseSalePrice().orElseThrow().currency().code());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, updated.baseSalePrice().orElseThrow().priceBasis());
    }

    @Test
    void updatePreservesNullZeroAndPositivePurchasePrices() {
        assertTrue(ProductPricing.legacy("TND", null, BigDecimal.ONE, Map.of(), Map.of(), BigDecimal.ZERO, false)
                .apply(new PricingChange(null, new BigDecimal("2"), null, null, null, null))
                .purchasePrice().isEmpty());
        assertEquals(0, ProductPricing.legacy("TND", BigDecimal.ZERO, BigDecimal.ONE, Map.of(), Map.of(), BigDecimal.ZERO, false)
                .apply(new PricingChange(null, new BigDecimal("2"), null, null, null, null))
                .purchasePrice().orElseThrow().amount().compareTo(BigDecimal.ZERO));
        assertEquals(0, ProductPricing.legacy("TND", new BigDecimal("10.001"), BigDecimal.ONE, Map.of(), Map.of(), BigDecimal.ZERO, false)
                .apply(new PricingChange(null, new BigDecimal("2"), null, null, null, null))
                .purchasePrice().orElseThrow().amount().compareTo(new BigDecimal("10.001")));
    }

    @Test
    void explicitlyConfiguredZeroUnitTariffIsNotDropped() {
        ProductPricing pricing = ProductPricing.legacy("TND", null, BigDecimal.ONE, Map.of(), Map.of(), BigDecimal.ZERO, false)
                .withConfiguredUnitPrices(new Unit("piece"), Map.of(new Unit("carton"), BigDecimal.ZERO), Map.of());

        assertTrue(pricing.configuredSalePrices().containsKey(new Unit("carton")));
        assertEquals(0, pricing.configuredSalePrices().get(new Unit("carton")).amount().compareTo(BigDecimal.ZERO));
    }

    @Test
    void changingCurrencyCannotRelabelExistingAmounts() {
        ProductPricing pricing = ProductPricing.legacy("TND", new BigDecimal("10"), BigDecimal.ONE,
                Map.of(), Map.of(), BigDecimal.ZERO, false);

        assertThrows(IllegalArgumentException.class,
                () -> pricing.apply(new PricingChange(null, null, "EUR", null, null, null)));
    }

    @Test
    void moneyKeepsExactDecimalWithoutRounding() {
        Money value = new Money(new BigDecimal("999999999.999"), new Currency("TND"), PriceBasis.TTC);
        assertEquals("999999999.999", value.amount().toPlainString());
    }
}
