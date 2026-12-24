package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.product.domain.Unit;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ProductPricingMutationTest {
    private final Currency tnd = new Currency("TND");
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(CurrencyScalePolicy.v1());

    @Test
    void p23a01_keepPreservesConfiguredAmountsBasisCurrencyAndScale() {
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("10.001"), new BigDecimal("20.000"),
                Map.of(new Unit("carton"), new BigDecimal("30.000")), Map.of(), new BigDecimal("0.19"), true);
        Money legacyPurchase = legacy.purchasePrice().orElseThrow();
        Money legacyUnitSale = legacy.configuredSalePrices().get(new Unit("carton"));

        ProductPricing changed = legacy.apply(new PricingMutation(PriceMutation.keep(),
                        PriceMutation.set(money("22.500", PriceBasis.TTC)), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer);

        assertSame(legacyPurchase, changed.purchasePrice().orElseThrow());
        assertSame(legacyUnitSale, changed.configuredSalePrices().get(new Unit("carton")));
        assertEquals(PriceBasis.LEGACY_UNKNOWN, changed.purchasePrice().orElseThrow().priceBasis());
        assertEquals("10.001", changed.purchasePrice().orElseThrow().amount().toPlainString());
        assertEquals(tnd, changed.purchasePrice().orElseThrow().currency());
        assertEquals(PriceBasis.TTC, changed.baseSalePrice().orElseThrow().priceBasis());
    }

    @Test
    void p23a02_setZeroAchatAndVenteMaintainsZeroDistinctFromAbsentWithFamilyBasis() {
        ProductPricing empty = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        assertTrue(empty.purchasePrice().isEmpty());
        assertTrue(empty.baseSalePrice().isEmpty());

        ProductPricing configuredZero = empty.apply(new PricingMutation(
                        PriceMutation.set(money("0", PriceBasis.HT)),
                        PriceMutation.set(money("0", PriceBasis.TTC)), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer);

        assertTrue(configuredZero.purchasePrice().isPresent());
        assertEquals(new BigDecimal("0.000"), configuredZero.purchasePrice().get().amount());
        assertEquals(PriceBasis.HT, configuredZero.purchasePrice().get().priceBasis());

        assertTrue(configuredZero.baseSalePrice().isPresent());
        assertEquals(new BigDecimal("0.000"), configuredZero.baseSalePrice().get().amount());
        assertEquals(PriceBasis.TTC, configuredZero.baseSalePrice().get().priceBasis());
    }

    @Test
    void p23a03_setPositiveAmountsUsesFamilyBasisAchatHtAndVenteTtc() {
        ProductPricing empty = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        ProductPricing changed = empty.apply(new PricingMutation(
                        PriceMutation.set(money("10.500", PriceBasis.HT)),
                        PriceMutation.set(money("20.750", PriceBasis.TTC)), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer);

        assertEquals(new BigDecimal("10.500"), changed.purchasePrice().orElseThrow().amount());
        assertEquals(PriceBasis.HT, changed.purchasePrice().orElseThrow().priceBasis());
        assertEquals(new BigDecimal("20.750"), changed.baseSalePrice().orElseThrow().amount());
        assertEquals(PriceBasis.TTC, changed.baseSalePrice().orElseThrow().priceBasis());
    }

    @Test
    void p23a04_clearSaleBaseLeavesPurchasePriceIntactAndSaleBaseAbsent() {
        ProductPricing initial = ProductPricing.legacy("TND", new BigDecimal("4.000"), new BigDecimal("8.000"),
                Map.of(), Map.of(), new BigDecimal("0.19"), true);
        PriceClearPolicy policy = PriceClearPolicy.of(PriceField.SALE_BASE);

        ProductPricing changed = initial.apply(new PricingMutation(
                        PriceMutation.keep(), PriceMutation.clear(), Map.of(), Map.of()),
                policy, canonicalizer);

        assertTrue(changed.baseSalePrice().isEmpty());
        assertTrue(changed.purchasePrice().isPresent());
        assertEquals("4.000", changed.purchasePrice().get().amount().toPlainString());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, changed.purchasePrice().get().priceBasis());
    }

    @Test
    void p23a05_clearWithoutFieldSpecificAuthorizationIsRejected() {
        ProductPricing initial = ProductPricing.legacy("TND", new BigDecimal("4.000"), new BigDecimal("8.000"),
                Map.of(), Map.of(), null, false);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> initial.apply(
                new PricingMutation(PriceMutation.clear(), PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.of(PriceField.SALE_BASE, PriceField.PURCHASE_UNIT, PriceField.SALE_UNIT),
                canonicalizer));
        assertTrue(ex.getMessage().contains("PURCHASE_BASE"));
        assertEquals("4.000", initial.purchasePrice().orElseThrow().amount().toPlainString());
    }

    @Test
    void p23a06_clearUnitTariffRemovesOnlyThatUnitTariff() {
        Unit box = new Unit("box");
        Unit carton = new Unit("carton");
        ProductPricing initial = ProductPricing.legacy("TND", new BigDecimal("4.000"), new BigDecimal("8.000"),
                Map.of(box, new BigDecimal("12.000"), carton, new BigDecimal("20.000")),
                Map.of(box, new BigDecimal("6.000")), new BigDecimal("0.19"), true);
        PriceClearPolicy clearOptionalUnitTariffs = PriceClearPolicy.of(
                PriceField.SALE_UNIT, PriceField.PURCHASE_UNIT);

        ProductPricing changed = initial.apply(new PricingMutation(PriceMutation.keep(), PriceMutation.keep(),
                        Map.of(box, PriceMutation.clear()), Map.of(carton, PriceMutation.clear())),
                clearOptionalUnitTariffs, canonicalizer);

        assertTrue(changed.configuredSalePrices().containsKey(box));
        assertFalse(changed.configuredSalePrices().containsKey(carton));
        assertFalse(changed.configuredPurchasePrices().containsKey(box));
        assertEquals("4.000", changed.purchasePrice().orElseThrow().amount().toPlainString());
        assertEquals("8.000", changed.baseSalePrice().orElseThrow().amount().toPlainString());
    }

    @Test
    void p23a07_unitPricesUseFamilyBasisAndConfiguredZeroRemainsPresent() {
        Unit carton = new Unit("carton");
        Unit pallet = new Unit("pallet");
        ProductPricing initial = ProductPricing.legacy("TND", new BigDecimal("4.000"), new BigDecimal("8.000"),
                Map.of(), Map.of(), null, false);

        ProductPricing changed = initial.apply(new PricingMutation(PriceMutation.keep(), PriceMutation.keep(),
                        Map.of(carton, PriceMutation.set(money("5.000", PriceBasis.HT))),
                        Map.of(pallet, PriceMutation.set(money("0", PriceBasis.TTC)))),
                PriceClearPolicy.none(), canonicalizer);

        assertEquals(PriceBasis.HT, changed.configuredPurchasePrices().get(carton).priceBasis());
        assertEquals(new BigDecimal("5.000"), changed.configuredPurchasePrices().get(carton).amount());
        assertEquals(PriceBasis.TTC, changed.configuredSalePrices().get(pallet).priceBasis());
        assertEquals(new BigDecimal("0.000"), changed.configuredSalePrices().get(pallet).amount());
    }

    @Test
    void p23a08_readLegacyUnknownBasisPreservedWithoutInference() {
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("15.200"), new BigDecimal("30.400"),
                Map.of(), Map.of(), new BigDecimal("0.19"), true);

        assertEquals(PriceBasis.LEGACY_UNKNOWN, legacy.purchasePrice().orElseThrow().priceBasis());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, legacy.baseSalePrice().orElseThrow().priceBasis());
        assertEquals("15.200", legacy.purchasePrice().orElseThrow().amount().toPlainString());
        assertEquals("30.400", legacy.baseSalePrice().orElseThrow().amount().toPlainString());
    }

    @Test
    void p23a09_mutationOutsidePricingPreservesLegacyValueWithoutPromotionToV2() {
        Unit box = new Unit("box");
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("10.000"), new BigDecimal("20.000"),
                Map.of(), Map.of(), new BigDecimal("0.19"), true);
        Money legacyPurchase = legacy.purchasePrice().orElseThrow();
        Money legacySale = legacy.baseSalePrice().orElseThrow();

        // 1. Independent unit packaging mutation preserves legacy base prices exactly
        ProductPricing updatedUnits = legacy.withConfiguredUnitPrices(new Unit("piece"),
                Map.of(box, new BigDecimal("40.000")), Map.of());
        assertSame(legacyPurchase, updatedUnits.purchasePrice().orElseThrow());
        assertSame(legacySale, updatedUnits.baseSalePrice().orElseThrow());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, updatedUnits.purchasePrice().orElseThrow().priceBasis());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, updatedUnits.baseSalePrice().orElseThrow().priceBasis());

        // 2. Mutation on base sale price preserves legacy purchase price untouched and unpromoted
        ProductPricing updatedSaleOnly = legacy.apply(new PricingMutation(
                        PriceMutation.keep(), PriceMutation.set(money("25.000", PriceBasis.TTC)),
                        Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer);
        assertSame(legacyPurchase, updatedSaleOnly.purchasePrice().orElseThrow());
        assertEquals(PriceBasis.LEGACY_UNKNOWN, updatedSaleOnly.purchasePrice().orElseThrow().priceBasis());
    }

    @Test
    void p23a10_attemptToWriteLegacyUnknownIsRejected() {
        ProductPricing empty = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> empty.apply(new PricingMutation(
                        PriceMutation.set(money("1.000", PriceBasis.LEGACY_UNKNOWN)), PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer));
        assertTrue(ex.getMessage().contains("Base de prix invalide"));
    }

    @Test
    void p23a11_attemptToReuseSameAmountUnderAnotherCurrencyIsRejectedWithoutConversion() {
        ProductPricing initial = ProductPricing.legacy("TND", new BigDecimal("10.000"), null, Map.of(), Map.of(), null, false);

        // 1. Cannot inject foreign currency into TND mutation
        IllegalArgumentException exForeign = assertThrows(IllegalArgumentException.class, () -> initial.apply(new PricingMutation(
                        PriceMutation.set(new Money(new BigDecimal("10.000"), new Currency("EUR"), PriceBasis.HT)),
                        PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer));
        assertTrue(exForeign.getMessage().contains("Un prix ne peut pas etre reutilise sous une autre devise"));

        // 2. Cannot relabel currency on existing prices without explicit conversion
        IllegalArgumentException exRelabel = assertThrows(IllegalArgumentException.class, () -> initial.apply(
                new PricingChange(null, null, "EUR", null, null, null)));
        assertTrue(exRelabel.getMessage().contains("Un changement de devise exige une conversion explicite"));
    }

    @Test
    void p23a18_excessScaleRejectedByDefaultWithoutImplicitRounding() {
        ProductPricing empty = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        // TND allows max 3 decimals; 4 decimals (10.0005) must be rejected
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> empty.apply(new PricingMutation(
                        PriceMutation.set(new Money(new BigDecimal("10.0005"), tnd, PriceBasis.HT)),
                        PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer));
        assertTrue(ex.getMessage().contains("Money scale exceeds"));
    }

    @Test
    void wrongBasisIsRejectedForPurchaseBase() {
        ProductPricing empty = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        assertThrows(IllegalArgumentException.class, () -> empty.apply(new PricingMutation(
                        PriceMutation.set(money("1.000", PriceBasis.TTC)), PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer));
    }

    @Test
    void keepOnlyMutationIsRejectedInsteadOfPretendingToChangePricing() {
        ProductPricing initial = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        assertThrows(IllegalArgumentException.class, () -> initial.apply(new PricingMutation(
                        PriceMutation.keep(), PriceMutation.keep(), Map.of(), Map.of()),
                PriceClearPolicy.none(), canonicalizer));
    }

    private Money money(String amount, PriceBasis basis) {
        return new Money(new BigDecimal(amount), tnd, basis);
    }
}
