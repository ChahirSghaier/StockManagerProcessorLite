package ch.sghaier.mystocky.fiscal;

import ch.sghaier.mystocky.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class FiscalLocalizationRegistryTest {

    private FiscalLocalizationRegistry registry;

    @BeforeEach
    void setUp() {
        registry = new FiscalLocalizationRegistry();
    }

    @Test
    @DisplayName("TN is ENABLED with TND, 3 decimals, and 19% default tax")
    void resolveTunisiaSuccessfully() {
        FiscalLocalization tn = registry.resolve("TN");
        assertNotNull(tn);
        assertEquals("TN", tn.countryCode());
        assertEquals("Tunisie", tn.countryName());
        assertEquals(LocalizationStatus.ENABLED, tn.status());
        assertEquals("TND", tn.defaultCurrencyCode());
        assertEquals(3, tn.currencyDecimals());
        assertEquals("DT", tn.currencySymbol());
        assertEquals(3, tn.roundingPolicy().scale());

        Optional<TaxProfile> profileOpt = tn.getActiveTaxProfile(LocalDate.now());
        assertTrue(profileOpt.isPresent());
        TaxProfile profile = profileOpt.get();
        assertEquals("TVA_19", profile.defaultSalesTaxCode());

        Optional<TaxDefinition> defaultTax = profile.getDefaultSalesTax();
        assertTrue(defaultTax.isPresent());
        assertEquals(new BigDecimal("0.190"), defaultTax.get().rate());

        // Check reduced rates existence
        assertTrue(profile.findTaxByCode("TVA_13").isPresent());
        assertEquals(new BigDecimal("0.130"), profile.findTaxByCode("TVA_13").get().rate());
        assertTrue(profile.findTaxByCode("TVA_7").isPresent());
        assertEquals(new BigDecimal("0.070"), profile.findTaxByCode("TVA_7").get().rate());
        assertTrue(profile.findTaxByCode("EXO_0").isPresent());
        assertEquals(BigDecimal.ZERO.setScale(3), profile.findTaxByCode("EXO_0").get().rate());
    }

    @Test
    @DisplayName("Case insensitivity: 'tn' or ' Tn ' resolves to TN")
    void resolveCaseInsensitive() {
        FiscalLocalization tn = registry.resolve(" tn ");
        assertNotNull(tn);
        assertEquals("TN", tn.countryCode());
    }

    @Test
    @DisplayName("PLANNED countries (FR, DZ, MA) are rejected on resolve()")
    void resolvePlannedCountryThrowsBusinessException() {
        BusinessException exFr = assertThrows(BusinessException.class, () -> registry.resolve("FR"));
        assertTrue(exFr.getMessage().contains("n'est pas encore activée"));

        BusinessException exDz = assertThrows(BusinessException.class, () -> registry.resolve("DZ"));
        assertTrue(exDz.getMessage().contains("n'est pas encore activée"));

        BusinessException exMa = assertThrows(BusinessException.class, () -> registry.resolve("MA"));
        assertTrue(exMa.getMessage().contains("n'est pas encore activée"));
    }

    @Test
    @DisplayName("Unknown country throws BusinessException")
    void resolveUnknownCountryThrowsBusinessException() {
        BusinessException ex = assertThrows(BusinessException.class, () -> registry.resolve("XX"));
        assertTrue(ex.getMessage().contains("non supportée"));
    }

    @Test
    @DisplayName("Null or blank country throws BusinessException")
    void resolveNullOrBlankThrowsBusinessException() {
        assertThrows(BusinessException.class, () -> registry.resolve(null));
        assertThrows(BusinessException.class, () -> registry.resolve("  "));
    }

    @Test
    @DisplayName("find() returns Optional even for PLANNED countries")
    void findReturnsOptional() {
        Optional<FiscalLocalization> frOpt = registry.find("FR");
        assertTrue(frOpt.isPresent());
        assertEquals(LocalizationStatus.PLANNED, frOpt.get().status());

        Optional<FiscalLocalization> xxOpt = registry.find("XX");
        assertTrue(xxOpt.isEmpty());
    }

    @Test
    @DisplayName("isEnabled() returns true only for ENABLED countries")
    void isEnabledCheck() {
        assertTrue(registry.isEnabled("TN"));
        assertFalse(registry.isEnabled("FR"));
        assertFalse(registry.isEnabled("XX"));
    }
}
