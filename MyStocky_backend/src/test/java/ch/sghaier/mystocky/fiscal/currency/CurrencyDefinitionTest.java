package ch.sghaier.mystocky.fiscal.currency;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("S20.1-A: CurrencyDefinition Contractual Tests")
class CurrencyDefinitionTest {

    @Test
    @DisplayName("Should instantiate valid CurrencyDefinition successfully")
    void shouldCreateValidCurrencyDefinition() {
        CurrencyDefinition currency = new CurrencyDefinition(
                "TND",
                788,
                "Dinar Tunisien",
                "DT",
                3,
                new BigDecimal("0.001"),
                true
        );

        assertEquals("TND", currency.code());
        assertEquals(788, currency.numericCode());
        assertEquals("Dinar Tunisien", currency.name());
        assertEquals("DT", currency.symbol());
        assertEquals(3, currency.decimalDigits());
        assertEquals(new BigDecimal("0.001"), currency.roundingIncrement());
        assertTrue(currency.active());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "tn", "TNDD", "123", "TN", "T-D", "tnd"})
    @DisplayName("Should reject invalid ISO 4217 alpha-3 code")
    void shouldRejectInvalidIsoAlpha3Code(String invalidCode) {
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition(
                        invalidCode,
                        788,
                        "Test",
                        "T",
                        2,
                        new BigDecimal("0.01"),
                        true
                )
        );
    }

    @Test
    @DisplayName("Should reject null code")
    void shouldRejectNullCode() {
        assertThrows(
                NullPointerException.class,
                () -> new CurrencyDefinition(
                        null,
                        788,
                        "Test",
                        "T",
                        2,
                        new BigDecimal("0.01"),
                        true
                )
        );
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 0, 1000, 1500})
    @DisplayName("Should reject numericCode outside 1..999")
    void shouldRejectInvalidNumericCode(int invalidNumeric) {
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition(
                        "EUR",
                        invalidNumeric,
                        "Euro",
                        "€",
                        2,
                        new BigDecimal("0.01"),
                        true
                )
        );
    }

    @Test
    @DisplayName("Should reject blank or null name")
    void shouldRejectBlankOrNullName() {
        assertThrows(
                NullPointerException.class,
                () -> new CurrencyDefinition("EUR", 978, null, "€", 2, new BigDecimal("0.01"), true)
        );
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition("EUR", 978, "   ", "€", 2, new BigDecimal("0.01"), true)
        );
    }

    @Test
    @DisplayName("Should reject blank or null symbol")
    void shouldRejectBlankOrNullSymbol() {
        assertThrows(
                NullPointerException.class,
                () -> new CurrencyDefinition("EUR", 978, "Euro", null, 2, new BigDecimal("0.01"), true)
        );
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition("EUR", 978, "Euro", "  ", 2, new BigDecimal("0.01"), true)
        );
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, -5, 7, 10})
    @DisplayName("Should reject decimalDigits outside 0..6")
    void shouldRejectInvalidDecimalDigits(int invalidDigits) {
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition(
                        "EUR",
                        978,
                        "Euro",
                        "€",
                        invalidDigits,
                        new BigDecimal("0.01"),
                        true
                )
        );
    }

    @Test
    @DisplayName("Should reject null or non-positive roundingIncrement")
    void shouldRejectInvalidRoundingIncrement() {
        assertThrows(
                NullPointerException.class,
                () -> new CurrencyDefinition("EUR", 978, "Euro", "€", 2, null, true)
        );
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition("EUR", 978, "Euro", "€", 2, BigDecimal.ZERO, true)
        );
        assertThrows(
                IllegalArgumentException.class,
                () -> new CurrencyDefinition("EUR", 978, "Euro", "€", 2, new BigDecimal("-0.01"), true)
        );
    }
}
