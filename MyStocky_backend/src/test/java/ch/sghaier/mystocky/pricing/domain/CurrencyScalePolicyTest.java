package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

class CurrencyScalePolicyTest {
    private final CurrencyScalePolicy policy = CurrencyScalePolicy.v1();

    @Test
    void v1IsAnExplicitSnapshotOfCurrentlySupportedCurrencies() {
        Map<String, Integer> registeredScales = new CurrencyRegistry().getAllActive().stream()
                .collect(Collectors.toMap(currency -> currency.code(), currency -> currency.decimalDigits()));

        assertEquals("money-scale-v1", policy.version());
        assertEquals(registeredScales, policy.scales());
        assertEquals(3, policy.scaleFor(new Currency("TND")));
    }

    @Test
    void unknownAndUnconfiguredCurrenciesHaveNoImplicitScale() {
        assertThrows(IllegalArgumentException.class, () -> policy.scaleFor(Currency.unknown()));
        assertThrows(IllegalArgumentException.class, () -> policy.scaleFor(new Currency("JPY")));
    }

    @Test
    void exactCanonicalizationPadsOnlyMissingFractionalDigits() {
        MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
        Money canonical = canonicalizer.canonicalizeExact(
                new Money(new BigDecimal("10"), new Currency("TND"), PriceBasis.TTC));

        assertEquals(new BigDecimal("10.000"), canonical.amount());
    }

    @Test
    void excessScaleIsRejectedUnlessUseCaseExplicitlyRequestsHalfUp() {
        MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
        Money input = new Money(new BigDecimal("10.0005"), new Currency("TND"), PriceBasis.HT);

        assertThrows(IllegalArgumentException.class, () -> canonicalizer.canonicalizeExact(input));
        assertEquals(new BigDecimal("10.001"), canonicalizer.roundHalfUp(input).amount());
        assertEquals(new BigDecimal("-10.001"), canonicalizer.roundHalfUp(
                new Money(new BigDecimal("-10.0005"), new Currency("TND"), PriceBasis.HT)).amount());
    }

    @Test
    void legacyUnknownPriceBasisIsNotCanonicalForNewWrites() {
        MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
        Money legacy = new Money(new BigDecimal("10"), new Currency("TND"), PriceBasis.LEGACY_UNKNOWN);

        assertThrows(IllegalArgumentException.class, () -> canonicalizer.canonicalizeExact(legacy));
        assertThrows(IllegalArgumentException.class, () -> canonicalizer.roundHalfUp(legacy));
    }
}
