package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.pricing.api.MoneyV2ProductPricingPort;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.pricing.domain.PricingMutation;
import ch.sghaier.mystocky.product.domain.ProductId;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class MoneyV2ProductPricingUseCaseTest {
    private static final ProductId PRODUCT_ID = new ProductId("product-1");

    @Test
    void setSaleKeepsUnknownLegacyPurchaseAndPersistsOnlyAfterValidation() {
        ProductPricing legacy = ProductPricing.legacy("TND", new BigDecimal("10.001"),
                new BigDecimal("20.000"), Map.of(), Map.of(), null, false);
        InMemoryPricingPort port = new InMemoryPricingPort(legacy, 1);
        MoneyV2ProductPricingUseCase useCase = useCase(port);

        MoneyV2ProductPricingResult result = useCase.execute(new MoneyV2ProductPricingCommand(
                PRODUCT_ID, PriceMutation.keep(),
                PriceMutation.set(new Money(new BigDecimal("30.001"), new Currency("TND"), PriceBasis.TTC))));

        assertEquals(2, result.pricingSchemaVersion());
        assertEquals(new BigDecimal("30.001"), result.pricing().baseSalePrice().orElseThrow().amount());
        assertEquals(PriceBasis.TTC, result.pricing().baseSalePrice().orElseThrow().priceBasis());
        assertTrue(result.pricing().purchasePrice().isEmpty());
        assertEquals(new BigDecimal("10.001"), result.historicalLegacy().purchasePrice().orElseThrow().amount());
        assertEquals(PriceBasis.LEGACY_UNKNOWN,
                result.historicalLegacy().purchasePrice().orElseThrow().priceBasis());
        assertEquals(1, port.saveCount);
        assertEquals(1, port.lockCount);
    }

    @Test
    void clearPurchaseIsRejectedBeforePersistence() {
        ProductPricing current = ProductPricing.legacy("TND", new BigDecimal("10.000"),
                new BigDecimal("20.000"), Map.of(), Map.of(), null, false);
        InMemoryPricingPort port = new InMemoryPricingPort(current, 2);
        MoneyV2ProductPricingUseCase useCase = useCase(port);

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(new MoneyV2ProductPricingCommand(
                PRODUCT_ID, PriceMutation.clear(), PriceMutation.keep())));

        assertEquals(0, port.saveCount);
        assertEquals("10.000", port.current.pricing().purchasePrice().orElseThrow().amount().toPlainString());
    }

    @Test
    void currencyMismatchIsRejectedBeforePersistence() {
        ProductPricing current = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        InMemoryPricingPort port = new InMemoryPricingPort(current, 1);
        MoneyV2ProductPricingUseCase useCase = useCase(port);

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(new MoneyV2ProductPricingCommand(
                PRODUCT_ID,
                PriceMutation.set(new Money(new BigDecimal("1.000"), new Currency("EUR"), PriceBasis.HT)),
                PriceMutation.keep())));

        assertEquals(0, port.saveCount);
        assertTrue(port.current.pricing().purchasePrice().isEmpty());
    }

    @Test
    void negativePriceIsRejectedBeforePersistence() {
        ProductPricing current = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        InMemoryPricingPort port = new InMemoryPricingPort(current, 1);
        MoneyV2ProductPricingUseCase useCase = useCase(port);

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(new MoneyV2ProductPricingCommand(
                PRODUCT_ID,
                PriceMutation.set(new Money(new BigDecimal("-0.001"), new Currency("TND"), PriceBasis.HT)),
                PriceMutation.keep())));

        assertEquals(0, port.saveCount);
        assertTrue(port.current.pricing().purchasePrice().isEmpty());
    }

    @Test
    void allKeepIsNotTreatedAsAnUpdate() {
        ProductPricing current = ProductPricing.legacy("TND", null, null, Map.of(), Map.of(), null, false);
        InMemoryPricingPort port = new InMemoryPricingPort(current, 1);
        MoneyV2ProductPricingUseCase useCase = useCase(port);

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(new MoneyV2ProductPricingCommand(
                PRODUCT_ID, PriceMutation.keep(), PriceMutation.keep())));

        assertEquals(0, port.lockCount);
        assertEquals(0, port.saveCount);
    }

    private static final class InMemoryPricingPort implements MoneyV2ProductPricingPort {
        private MoneyV2ProductPricingResult current;
        private int lockCount;
        private int saveCount;

        private InMemoryPricingPort(ProductPricing pricing, int schemaVersion) {
            this.current = new MoneyV2ProductPricingResult(schemaVersion, pricing, pricing);
        }

        @Override
        public void lockForPricingUpdate(ProductId productId) {
            lockCount++;
        }

        @Override
        public Optional<MoneyV2ProductPricingPort.Snapshot> findByProductId(ProductId productId) {
            return PRODUCT_ID.equals(productId)
                    ? Optional.of(new MoneyV2ProductPricingPort.Snapshot(
                            current.pricingSchemaVersion(), current.pricing(), current.historicalLegacy()))
                    : Optional.empty();
        }

        @Override
        public void save(ProductId productId, PricingMutation mutation,
                         ProductPricing updatedPricing, int expectedSchemaVersion) {
            saveCount++;
            assertEquals(current.pricingSchemaVersion(), expectedSchemaVersion);
            var previous = current;
            var purchase = commandValue(mutation.purchasePrice(), previous, updatedPricing, true);
            var sale = commandValue(mutation.baseSalePrice(), previous, updatedPricing, false);
            ProductPricing canonical = new ProductPricing(updatedPricing.currency(), purchase, sale,
                    previous.pricing().configuredSalePrices(), previous.pricing().configuredPurchasePrices(),
                    updatedPricing.taxRate(), updatedPricing.taxApplicable());
            current = new MoneyV2ProductPricingResult(2, canonical, previous.historicalLegacy());
        }

        private Optional<Money> commandValue(PriceMutation<Money> mutation,
                                             MoneyV2ProductPricingResult previous,
                                             ProductPricing updatedPricing,
                                             boolean purchase) {
            if (mutation instanceof PriceMutation.Keep<?>) {
                return previous.pricingSchemaVersion() == 1 ? Optional.empty()
                        : purchase ? previous.pricing().purchasePrice() : previous.pricing().baseSalePrice();
            }
            if (mutation instanceof PriceMutation.Clear<?>) return Optional.empty();
            return purchase ? updatedPricing.purchasePrice() : updatedPricing.baseSalePrice();
        }
    }

    private MoneyV2ProductPricingUseCase useCase(MoneyV2ProductPricingPort port) {
        return new MoneyV2ProductPricingUseCase(port, (productId, businessDate) -> {
            throw new AssertionError("Purchase tax resolution is only expected for an Agent projection");
        });
    }
}
