package ch.sghaier.mystocky.fiscal.currency;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("S20.1-A: CurrencyRegistry Authority Tests")
class CurrencyRegistryTest {

    private CurrencyRegistry registry;

    @BeforeEach
    void setUp() {
        registry = new CurrencyRegistry();
    }

    @Test
    @DisplayName("Should contain TND with canonical ISO 4217 metadata")
    void shouldResolveTndCorrectly() {
        CurrencyDefinition tnd = registry.require("TND");
        assertNotNull(tnd);
        assertEquals("TND", tnd.code());
        assertEquals(788, tnd.numericCode());
        assertEquals("Dinar Tunisien", tnd.name());
        assertEquals("DT", tnd.symbol());
        assertEquals(3, tnd.decimalDigits());
        assertEquals(new BigDecimal("0.001"), tnd.roundingIncrement());
        assertTrue(tnd.active());
    }

    @Test
    @DisplayName("Should contain EUR and USD with standard 2 decimal digits")
    void shouldResolveMajorInternationalCurrencies() {
        CurrencyDefinition eur = registry.require("EUR");
        assertEquals("EUR", eur.code());
        assertEquals(978, eur.numericCode());
        assertEquals("Euro", eur.name());
        assertEquals("€", eur.symbol());
        assertEquals(2, eur.decimalDigits());
        assertEquals(new BigDecimal("0.01"), eur.roundingIncrement());

        CurrencyDefinition usd = registry.require("USD");
        assertEquals("USD", usd.code());
        assertEquals(840, usd.numericCode());
        assertEquals("US Dollar", usd.name());
        assertEquals("$", usd.symbol());
        assertEquals(2, usd.decimalDigits());
        assertEquals(new BigDecimal("0.01"), usd.roundingIncrement());
    }

    @Test
    @DisplayName("Should perform case-insensitive and whitespace-tolerant lookups")
    void shouldBeCaseAndWhitespaceInsensitive() {
        Optional<CurrencyDefinition> lower = registry.find("tnd");
        assertTrue(lower.isPresent());
        assertEquals("TND", lower.get().code());

        Optional<CurrencyDefinition> padded = registry.find("  eur  ");
        assertTrue(padded.isPresent());
        assertEquals("EUR", padded.get().code());
    }

    @Test
    @DisplayName("Should throw CurrencyNotFoundException for unknown currency code")
    void shouldThrowOnUnknownCurrency() {
        CurrencyNotFoundException ex = assertThrows(
                CurrencyNotFoundException.class,
                () -> registry.require("XYZ")
        );
        assertEquals("XYZ", ex.getCurrencyCode());
        assertTrue(ex.getMessage().contains("XYZ"));
    }

    @Test
    @DisplayName("Should return false from isSupported for unknown or blank codes")
    void shouldReturnFalseForUnsupportedCurrencies() {
        assertFalse(registry.isSupported("XYZ"));
        assertFalse(registry.isSupported(""));
        assertFalse(registry.isSupported(null));
        assertTrue(registry.isSupported("TND"));
        assertTrue(registry.isSupported("EUR"));
    }

    @Test
    @DisplayName("Should return immutable list of all active currencies")
    void shouldReturnAllActiveCurrencies() {
        List<CurrencyDefinition> active = registry.getAllActive();
        assertNotNull(active);
        assertFalse(active.isEmpty());
        assertTrue(active.stream().anyMatch(c -> "TND".equals(c.code())));
        assertTrue(active.stream().anyMatch(c -> "EUR".equals(c.code())));
        assertTrue(active.stream().anyMatch(c -> "USD".equals(c.code())));

        assertThrows(UnsupportedOperationException.class, () -> active.add(
                new CurrencyDefinition("XXX", 999, "Fake", "X", 2, new BigDecimal("0.01"), true)
        ));
    }
}
