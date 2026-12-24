package ch.sghaier.mystocky.pricing.internal.persistence;

import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class MoneyPersistenceCodecTest {
    private final CurrencyScalePolicy policy = CurrencyScalePolicy.v1();
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
    private final MoneyPersistenceCodec codec = new MoneyPersistenceCodec(policy);

    @Test
    void tndMinorUnitsRoundTripExactlyAndKeepScale() {
        for (String amount : new String[]{"0.001", "1.001", "10.001", "10.000"}) {
            Money expected = canonicalizer.canonicalizeExact(money(amount));

            MoneyPersistenceValue stored = codec.encode(expected);
            Money actual = codec.decode(stored);

            assertEquals(expected, actual, amount);
            assertEquals(expected.amount().scale(), stored.currencyScale());
        }
        assertEquals(10_001L, codec.encode(canonicalizer.canonicalizeExact(money("10.001"))).amountMinor());
        assertEquals(10_000L, codec.encode(canonicalizer.canonicalizeExact(money("10.000"))).amountMinor());
    }

    @Test
    void currenciesWithDifferentScalesAndNegativeAmountsRemainExact() {
        Money euro = new Money(new BigDecimal("1.23"), new Currency("EUR"), PriceBasis.HT);
        Money zeroScale = new Money(new BigDecimal("-123"), new Currency("XOF"), PriceBasis.TTC);
        Money negativeTnd = new Money(new BigDecimal("-1.001"), new Currency("TND"), PriceBasis.HT);

        assertEquals(123L, codec.encode(canonicalizer.canonicalizeExact(euro)).amountMinor());
        assertEquals(2, codec.encode(canonicalizer.canonicalizeExact(euro)).currencyScale());
        assertEquals(-123L, codec.encode(canonicalizer.canonicalizeExact(zeroScale)).amountMinor());
        assertEquals(0, codec.encode(canonicalizer.canonicalizeExact(zeroScale)).currencyScale());
        assertEquals(-1_001L, codec.encode(canonicalizer.canonicalizeExact(negativeTnd)).amountMinor());
    }

    @Test
    void nullAndConfiguredZeroHaveDifferentPersistenceRepresentations() {
        MoneyPersistenceValue absent = codec.encodeNullable(null);
        MoneyPersistenceValue zero = codec.encode(canonicalizer.canonicalizeExact(money("0")));

        assertTrue(absent.isAbsent());
        assertNull(codec.decodeNullable(absent));
        assertFalse(zero.isAbsent());
        assertEquals(0L, zero.amountMinor());
        assertEquals(new BigDecimal("0.000"), codec.decode(zero).amount());
    }

    @Test
    void signedInt64BoundaryValuesRoundTripAndAdjacentAmountsAreRejected() {
        Money maximum = money(BigDecimal.valueOf(Long.MAX_VALUE, 3));
        Money minimum = money(BigDecimal.valueOf(Long.MIN_VALUE, 3));

        assertEquals(Long.MAX_VALUE, codec.encode(maximum).amountMinor());
        assertEquals(Long.MIN_VALUE, codec.encode(minimum).amountMinor());
        assertEquals(maximum, codec.decode(codec.encode(maximum)));
        assertEquals(minimum, codec.decode(codec.encode(minimum)));

        assertOverflow("9223372036854775.808");
        assertOverflow("-9223372036854775.809");
        assertOverflow("999999999999999999.999");
    }

    @Test
    void codecRejectsUncanonicalScaleInsteadOfRounding() {
        Money extraScale = money("10.0005");

        assertThrows(MoneyPersistenceException.class, () -> codec.encode(extraScale));
        Money roundedAtExplicitBoundary = canonicalizer.roundHalfUp(extraScale);
        assertEquals(10_001L, codec.encode(roundedAtExplicitBoundary).amountMinor());
    }

    @Test
    void codecRejectsLegacyUnknownBasisAndCorruptMetadata() {
        Money legacy = new Money(new BigDecimal("10.000"), new Currency("TND"), PriceBasis.LEGACY_UNKNOWN);

        assertThrows(MoneyPersistenceException.class, () -> codec.encode(legacy));
        assertThrows(IllegalArgumentException.class,
                () -> new MoneyPersistenceValue(0L, "TND", null, "TTC", CurrencyScalePolicy.V1));
        assertThrows(MoneyPersistenceException.class, () -> codec.decode(
                new MoneyPersistenceValue(1L, "TND", 2, "TTC", CurrencyScalePolicy.V1)));
        assertThrows(MoneyPersistenceException.class, () -> codec.decode(
                new MoneyPersistenceValue(1L, "TND", 3, "TTC", "money-scale-v99")));
    }

    private void assertOverflow(String amount) {
        Money canonical = canonicalizer.canonicalizeExact(money(amount));
        MoneyPersistenceException exception = assertThrows(MoneyPersistenceException.class,
                () -> codec.encode(canonical));
        assertTrue(exception.getMessage().contains("signed int64"));
    }

    private Money money(String amount) {
        return money(new BigDecimal(amount));
    }

    private Money money(BigDecimal amount) {
        return new Money(amount, new Currency("TND"), PriceBasis.TTC);
    }
}
