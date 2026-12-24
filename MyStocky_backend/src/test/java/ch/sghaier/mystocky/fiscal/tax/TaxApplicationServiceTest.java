package ch.sghaier.mystocky.fiscal.tax;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.fiscal.*;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("S20.2-A: TaxApplicationService & Multi-Rate Tax Engine Tests")
class TaxApplicationServiceTest {

    @Mock
    private JpaCompanySettingsRepository companySettingsRepository;

    private FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private TaxApplicationService taxApplicationService;

    @BeforeEach
    void setUp() {
        CurrencyRegistry currencyRegistry = new CurrencyRegistry();
        fiscalLocalizationRegistry = new FiscalLocalizationRegistry(currencyRegistry);
        taxApplicationService = new TaxApplicationService(fiscalLocalizationRegistry, companySettingsRepository);
    }

    @Test
    @DisplayName("Should resolve active company tax profile for TN")
    void shouldResolveActiveCompanyTaxProfile() {
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setFiscalCountry("TN");
        when(companySettingsRepository.findAll()).thenReturn(List.of(settings));

        TaxProfile profile = taxApplicationService.resolveActiveCompanyTaxProfile(LocalDate.of(2026, 1, 1));
        assertNotNull(profile);
        assertEquals("TN_STANDARD", profile.id());
        assertEquals("TN", profile.countryCode());
        assertEquals("TVA_19", profile.defaultSalesTaxCode());
        assertEquals(4, profile.taxes().size());
    }

    @Test
    @DisplayName("Should adapt tax according to FiscalPosition (STANDARD vs EXEMPTED vs EXPORT)")
    void shouldAdaptTaxAccordingToFiscalPosition() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();

        // STANDARD: returns nominal tax
        TaxDefinition standardTax = taxApplicationService.resolveTax("TVA_19", profile, FiscalPosition.STANDARD);
        assertEquals("TVA_19", standardTax.code());
        assertEquals(new BigDecimal("0.190"), standardTax.rate());

        // EXEMPTED: substitutes to EXO_0 (0%)
        TaxDefinition exemptedTax = taxApplicationService.resolveTax("TVA_19", profile, FiscalPosition.EXEMPTED);
        assertEquals("EXO_0", exemptedTax.code());
        assertEquals(0, BigDecimal.ZERO.compareTo(exemptedTax.rate()));

        // EXPORT: substitutes to EXO_0 (0%)
        TaxDefinition exportTax = taxApplicationService.resolveTax("TVA_19", profile, FiscalPosition.EXPORT);
        assertEquals("EXO_0", exportTax.code());
        assertEquals(0, BigDecimal.ZERO.compareTo(exportTax.rate()));
    }

    @Test
    @DisplayName("Should reject unknown tax code with FiscalLocalizationException")
    void shouldRejectUnknownTaxCode() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();

        FiscalLocalizationException ex = assertThrows(
                FiscalLocalizationException.class,
                () -> taxApplicationService.resolveTax("TVA_99", profile, FiscalPosition.STANDARD)
        );
        assertTrue(ex.getMessage().contains("TVA_99"));
    }

    @Test
    @DisplayName("Should calculate line tax for B2B wholesale (HT entered, tax added)")
    void shouldCalculateLineTaxForB2bWholesale() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();
        TaxDefinition vat19 = profile.findTaxByCode("TVA_19").orElseThrow();

        // 100.000 HT x 2 units @ 19%
        AppliedTax lineTax = taxApplicationService.calculateLineTax(
                new BigDecimal("100.000"),
                2.0,
                vat19,
                false,
                RoundingPolicy.DEFAULT_TN
        );

        assertEquals("TVA_19", lineTax.taxCode());
        assertEquals(new BigDecimal("200.000"), lineTax.taxableBase());
        assertEquals(new BigDecimal("38.000"), lineTax.taxAmount());
        assertEquals(new BigDecimal("238.000"), lineTax.totalTTC());
        assertFalse(lineTax.includedInPrice());
    }

    @Test
    @DisplayName("Should calculate line tax for POS retail (TTC entered, HT back-calculated)")
    void shouldCalculateLineTaxForPosRetail() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();
        TaxDefinition vat19 = profile.findTaxByCode("TVA_19").orElseThrow();

        // 119.000 TTC x 1 unit @ 19% -> 100.000 HT, 19.000 TVA
        AppliedTax lineTax = taxApplicationService.calculateLineTax(
                new BigDecimal("119.000"),
                1.0,
                vat19,
                true,
                RoundingPolicy.DEFAULT_TN
        );

        assertEquals("TVA_19", lineTax.taxCode());
        assertEquals(new BigDecimal("100.000"), lineTax.taxableBase());
        assertEquals(new BigDecimal("19.000"), lineTax.taxAmount());
        assertEquals(new BigDecimal("119.000"), lineTax.totalTTC());
        assertTrue(lineTax.includedInPrice());
    }

    @Test
    @DisplayName("Should calculate line tax with millime rounding (10.500 TTC @ 19%)")
    void shouldCalculateLineTaxWithMillimeRounding() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();
        TaxDefinition vat19 = profile.findTaxByCode("TVA_19").orElseThrow();

        // 10.500 TTC / 1.19 = 8.823529... -> 8.824 HT, 1.676 TVA
        AppliedTax lineTax = taxApplicationService.calculateLineTax(
                new BigDecimal("10.500"),
                1.0,
                vat19,
                true,
                RoundingPolicy.DEFAULT_TN
        );

        assertEquals(new BigDecimal("8.824"), lineTax.taxableBase());
        assertEquals(new BigDecimal("1.676"), lineTax.taxAmount());
        // Strict equality HT + TVA == TTC
        assertEquals(new BigDecimal("10.500"), lineTax.totalTTC());
    }

    @Test
    @DisplayName("Should handle 0% exempt tax correctly (EXO_0)")
    void shouldHandleExemptTaxCorrectly() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();
        TaxDefinition exo0 = profile.findTaxByCode("EXO_0").orElseThrow();

        AppliedTax lineTax = taxApplicationService.calculateLineTax(
                new BigDecimal("50.000"),
                1.0,
                exo0,
                false,
                RoundingPolicy.DEFAULT_TN
        );

        assertEquals("EXO_0", lineTax.taxCode());
        assertEquals(new BigDecimal("50.000"), lineTax.taxableBase());
        assertEquals(new BigDecimal("0.000"), lineTax.taxAmount());
        assertEquals(new BigDecimal("50.000"), lineTax.totalTTC());
    }

    @Test
    @DisplayName("Should aggregate multi-rate document lines into TaxSummary (19% + 13% + 7% + 0%)")
    void shouldAggregateMultiRateDocumentTaxes() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();
        TaxDefinition vat19 = profile.findTaxByCode("TVA_19").orElseThrow();
        TaxDefinition vat13 = profile.findTaxByCode("TVA_13").orElseThrow();
        TaxDefinition vat7 = profile.findTaxByCode("TVA_7").orElseThrow();
        TaxDefinition exo0 = profile.findTaxByCode("EXO_0").orElseThrow();

        // 4 lines with distinct rates:
        AppliedTax line1 = taxApplicationService.calculateLineTax(new BigDecimal("100.000"), 1.0, vat19, false, RoundingPolicy.DEFAULT_TN);
        AppliedTax line2 = taxApplicationService.calculateLineTax(new BigDecimal("50.000"), 1.0, vat13, false, RoundingPolicy.DEFAULT_TN);
        AppliedTax line3 = taxApplicationService.calculateLineTax(new BigDecimal("20.000"), 1.0, vat7, false, RoundingPolicy.DEFAULT_TN);
        AppliedTax line4 = taxApplicationService.calculateLineTax(new BigDecimal("10.000"), 1.0, exo0, false, RoundingPolicy.DEFAULT_TN);

        TaxCalculationResult result = taxApplicationService.computeTaxSummary(
                List.of(line1, line2, line3, line4),
                RoundingPolicy.DEFAULT_TN
        );

        // Verification of totals:
        // HT: 100 + 50 + 20 + 10 = 180.000
        // TVA: 19.000 + 6.500 + 1.400 + 0 = 26.900
        // TTC: 180.000 + 26.900 = 206.900
        assertEquals(new BigDecimal("180.000"), result.totalHT());
        assertEquals(new BigDecimal("26.900"), result.totalTax());
        assertEquals(new BigDecimal("206.900"), result.totalTTC());

        // Verification of tax summary: 4 lines sorted descending
        List<TaxSummaryLine> summary = result.taxSummary();
        assertEquals(4, summary.size());

        assertEquals("TVA_19", summary.get(0).taxCode());
        assertEquals(new BigDecimal("0.190"), summary.get(0).rate());
        assertEquals(new BigDecimal("100.000"), summary.get(0).taxableBase());
        assertEquals(new BigDecimal("19.000"), summary.get(0).taxAmount());

        assertEquals("TVA_13", summary.get(1).taxCode());
        assertEquals(new BigDecimal("0.130"), summary.get(1).rate());
        assertEquals(new BigDecimal("50.000"), summary.get(1).taxableBase());
        assertEquals(new BigDecimal("6.500"), summary.get(1).taxAmount());

        assertEquals("TVA_7", summary.get(2).taxCode());
        assertEquals(new BigDecimal("0.070"), summary.get(2).rate());
        assertEquals(new BigDecimal("20.000"), summary.get(2).taxableBase());
        assertEquals(new BigDecimal("1.400"), summary.get(2).taxAmount());

        assertEquals("EXO_0", summary.get(3).taxCode());
        assertEquals(0, BigDecimal.ZERO.compareTo(summary.get(3).rate()));
        assertEquals(new BigDecimal("10.000"), summary.get(3).taxableBase());
        assertEquals(new BigDecimal("0.000"), summary.get(3).taxAmount());
    }

    @Test
    @DisplayName("Should handle empty lines safely in computeTaxSummary")
    void shouldHandleEmptyLinesSafely() {
        TaxCalculationResult result = taxApplicationService.computeTaxSummary(List.of(), RoundingPolicy.DEFAULT_TN);
        assertNotNull(result);
        assertEquals(new BigDecimal("0.000"), result.totalHT());
        assertEquals(new BigDecimal("0.000"), result.totalTax());
        assertEquals(new BigDecimal("0.000"), result.totalTTC());
        assertTrue(result.taxSummary().isEmpty());
    }
}
