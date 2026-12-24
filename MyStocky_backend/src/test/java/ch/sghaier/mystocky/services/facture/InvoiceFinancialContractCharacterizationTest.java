package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.tax.TaxApplicationService;
import ch.sghaier.mystocky.sales.domain.invoice.GlobalDiscountPolicy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InvoiceFinancialContractCharacterizationTest {

    private FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private FactureTotalsService factureTotalsService;

    @BeforeEach
    void setUp() {
        JpaCompanySettingsRepository companySettingsRepository = mock(JpaCompanySettingsRepository.class);
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        fiscalLocalizationRegistry = new FiscalLocalizationRegistry();
        factureTotalsService = new FactureTotalsService(
                new TaxApplicationService(fiscalLocalizationRegistry, companySettingsRepository)
        );
    }

    @Test
    void currentTnProfileDefinesExemptionButNoDistinctTaxableZeroRate() {
        TaxProfile profile = fiscalLocalizationRegistry.resolve("TN").getLatestTaxProfile().orElseThrow();

        assertTrue(profile.findTaxByCode("EXO_0").isPresent());
        assertFalse(profile.findTaxByCode("TVA_0").isPresent());
    }

    @Test
    @Disabled("Historical FE-2.4.1 behavior; superseded by the line-count acceptance contract")
    void lineCalculationAggregatesMultipleTaxCodesButCurrentlyReportsZeroLineCounts() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>(List.of(
                        line("TVA_19", "100.000"),
                        line("TVA_13", "50.000"),
                        line("TVA_7", "20.000"),
                        line("EXO_0", "10.000")
                )))
                .build();

        factureTotalsService.refreshPersistentTotals(facture);

        assertMoney("180.000", facture.getMontantHT());
        assertMoney("26.900", facture.getTva());
        assertMoney("206.900", facture.getMontantTTC());
        assertEquals(List.of("TVA_19", "TVA_13", "TVA_7", "EXO_0"),
                facture.getTaxSummary().stream().map(summary -> summary.taxCode()).toList());
        assertEquals(List.of(0, 0, 0, 0),
                facture.getTaxSummary().stream().map(summary -> summary.lineCount()).toList());
        assertMoney("0.000", facture.getTaxSummary().get(3).taxAmount());
        assertEquals("EXO_0", facture.getLignes().get(3).getTaxCode());
    }

    @Test
    @Disabled("Historical FE-2.4.1 behavior; superseded by explicit tax-treatment acceptance")
    void nonApplicableAndExemptLinesCurrentlyShareTheSameZeroRateTaxSummary() {
        LigneFacture nonApplicableLine = line(null, "10.000");
        nonApplicableLine.setTvaApplicable(Boolean.FALSE);
        Facture nonApplicable = Facture.builder()
                .lignes(new ArrayList<>(List.of(nonApplicableLine)))
                .build();
        Facture exempt = Facture.builder()
                .lignes(new ArrayList<>(List.of(line("EXO_0", "10.000"))))
                .build();

        factureTotalsService.refreshPersistentTotals(nonApplicable);
        factureTotalsService.refreshPersistentTotals(exempt);

        assertFalse(nonApplicable.getTvaApplicable());
        assertFalse(exempt.getTvaApplicable());
        assertEquals("EXO_0", nonApplicable.getTaxSummary().get(0).taxCode());
        assertEquals("EXO_0", exempt.getTaxSummary().get(0).taxCode());
        assertMoney("0.000", nonApplicable.getTaxSummary().get(0).taxAmount());
        assertMoney("0.000", exempt.getTaxSummary().get(0).taxAmount());
    }

    @Test
    @Disabled("Historical FE-2.4.1 behavior; superseded by manual-total consistency acceptance")
    void manualTotalsCurrentlyPreserveInconsistentHtVatAndTtcValues() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.19"))
                .build();

        factureTotalsService.applyPersistentTotalsFromRequest(
                facture,
                new BigDecimal("100.000"),
                new BigDecimal("1.000"),
                new BigDecimal("119.000")
        );

        assertMoney("100.000", facture.getMontantHT());
        assertMoney("1.000", facture.getTva());
        assertMoney("119.000", facture.getMontantTTC());
        assertNotEquals(0, facture.getMontantHT().add(facture.getTva()).compareTo(facture.getMontantTTC()));
        assertNull(facture.getTaxCalculationSnapshot());
    }

    @Test
    void globalDiscountCurrentlyReducesAmountToCollectWithoutReallocatingLineTax() {
        Facture facture = Facture.builder()
                .statut(ch.sghaier.mystocky.entities.facture.FactureStatus.EN_ATTENTE)
                .lignes(new ArrayList<>(List.of(line("TVA_19", "100.000"))))
                .build();
        factureTotalsService.refreshPersistentTotals(facture);
        List<BigDecimal> taxByCodeBeforeDiscount = facture.getTaxSummary().stream()
                .map(summary -> summary.taxAmount())
                .toList();

        new GlobalDiscountPolicy().apply(facture, new BigDecimal("5.000"));
        facture.setMontantPaye(new BigDecimal("50.000"));

        assertMoney("100.000", facture.getMontantHT());
        assertMoney("19.000", facture.getTva());
        assertMoney("119.000", facture.getMontantTTC());
        assertMoney("5.000", facture.getRemiseGlobale());
        assertMoney("114.000", facture.netAEncaisser());
        assertMoney("64.000", facture.getResteAPayer());
        assertEquals(taxByCodeBeforeDiscount, facture.getTaxSummary().stream()
                .map(summary -> summary.taxAmount())
                .toList());
    }

    private LigneFacture line(String taxCode, String unitPrice) {
        return LigneFacture.builder()
                .nomProduit(taxCode)
                .quantite(1d)
                .prixUnitaire(new BigDecimal(unitPrice))
                .prixTtcSaisi(Boolean.FALSE)
                .tauxTva(new BigDecimal("0.19"))
                .taxCode(taxCode)
                .tvaApplicable(Boolean.TRUE)
                .build();
    }

    private void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }
}
