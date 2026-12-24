package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.TaxTreatment;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxScope;
import ch.sghaier.mystocky.fiscal.tax.TaxApplicationService;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InvoiceFinancialContractAcceptanceTest {

    private FactureTotalsService totalsService;
    private JpaProductRepository productRepository;
    private FactureTaxService factureTaxService;

    @BeforeEach
    void setUp() {
        JpaCompanySettingsRepository companySettingsRepository = mock(JpaCompanySettingsRepository.class);
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        TaxApplicationService taxApplicationService = new TaxApplicationService(
                new FiscalLocalizationRegistry(),
                companySettingsRepository
        );
        totalsService = new FactureTotalsService(taxApplicationService);
        productRepository = mock(JpaProductRepository.class);
        factureTaxService = new FactureTaxService(productRepository, taxApplicationService);
    }

    @Test
    void manualTotalsMustBeArithmeticallyConsistentAtTndScale() {
        Facture facture = Facture.builder().lignes(new ArrayList<>()).build();

        assertThrows(IllegalArgumentException.class, () -> totalsService.applyPersistentTotalsFromRequest(
                facture,
                new BigDecimal("100.000"),
                new BigDecimal("1.000"),
                new BigDecimal("119.000")
        ));

        Facture consistent = Facture.builder().lignes(new ArrayList<>()).build();
        totalsService.applyPersistentTotalsFromRequest(
                consistent,
                new BigDecimal("100.0004"),
                new BigDecimal("19.0004"),
                new BigDecimal("119.0004")
        );
        assertMoney("100.000", consistent.getMontantHT());
        assertMoney("19.000", consistent.getTva());
        assertMoney("119.000", consistent.getMontantTTC());
    }

    @Test
    void calculatedTaxSummaryHasAccurateCountsAndKeepsExemptDistinctFromNotApplicable() {
        LigneFacture taxable = line("TVA_19", true);
        LigneFacture exempt = line("EXO_0", false);
        LigneFacture notApplicable = line(null, false);
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>(List.of(taxable, exempt, notApplicable)))
                .build();

        totalsService.refreshPersistentTotals(facture);

        assertEquals(TaxTreatment.TAXABLE, taxable.getTaxTreatment());
        assertEquals(TaxTreatment.EXEMPT, exempt.getTaxTreatment());
        assertEquals(TaxTreatment.NOT_APPLICABLE, notApplicable.getTaxTreatment());
        assertEquals(List.of(TaxTreatment.TAXABLE, TaxTreatment.EXEMPT, TaxTreatment.NOT_APPLICABLE),
                facture.getTaxSummary().stream().map(summary -> summary.taxTreatment()).toList());
        assertEquals(List.of(1, 1, 1),
                facture.getTaxSummary().stream().map(summary -> summary.lineCount()).toList());
        assertMoney("1.900", facture.getTva());
    }

    @Test
    void replacementForMultiTaxCharacterizationKeepsTotalsGroupsAndPerGroupLineCounts() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>(List.of(
                        line("TVA_19", true, "100.000"),
                        line("TVA_19", true, "10.000"),
                        line("TVA_13", true, "50.000"),
                        line("TVA_7", true, "20.000"),
                        line("EXO_0", false, "10.000")
                )))
                .build();

        totalsService.refreshPersistentTotals(facture);

        assertMoney("190.000", facture.getMontantHT());
        assertMoney("28.800", facture.getTva());
        assertMoney("218.800", facture.getMontantTTC());
        assertEquals(List.of("TVA_19", "TVA_13", "TVA_7", "EXO_0"),
                facture.getTaxSummary().stream().map(summary -> summary.taxCode()).toList());
        assertEquals(List.of(2, 1, 1, 1),
                facture.getTaxSummary().stream().map(summary -> summary.lineCount()).toList());
        assertMoney("10.000", facture.getTaxSummary().get(3).taxableBase());
        assertMoney("0.000", facture.getTaxSummary().get(3).taxAmount());
    }

    @Test
    void taxTreatmentDistinguishesZeroRatedFromExemptAndNotApplicable() {
        TaxDefinition zeroRate = new TaxDefinition(
                "TEST_ZERO",
                "Configured zero rate",
                BigDecimal.ZERO,
                TaxScope.BOTH,
                false,
                true,
                null,
                null
        );
        TaxDefinition standardRate = new TaxDefinition(
                "TVA_19",
                "TVA Normale 19%",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                true,
                null,
                null
        );

        assertEquals(TaxTreatment.ZERO_RATED,
                totalsService.resolveTaxTreatment("TEST_ZERO", true, zeroRate));
        assertEquals(TaxTreatment.EXEMPT,
                totalsService.resolveTaxTreatment("EXO_0", false, zeroRate));
        assertEquals(TaxTreatment.NOT_APPLICABLE,
                totalsService.resolveTaxTreatment(null, false, zeroRate));
        assertEquals(TaxTreatment.TAXABLE,
                totalsService.resolveTaxTreatment("TVA_19", true, standardRate));
        assertEquals(TaxTreatment.TAXABLE,
                totalsService.resolveTaxTreatment("TVA_19", false, standardRate));
    }

    @Test
    void explicitProductTaxCodeRemainsAuthoritativeWithoutLegacyNumericRate() {
        ProductJpa product = new ProductJpa();
        product.setTaxCode("TVA_19");
        product.setTauxTva(null);
        when(productRepository.findById("product-tax-code")).thenReturn(Optional.of(product));

        Facture facture = Facture.builder()
                .type(TypeFacture.VENTE)
                .lignes(new ArrayList<>(List.of(LigneFacture.builder()
                        .produitId("product-tax-code")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("119.000"))
                        .prixTtcSaisi(Boolean.TRUE)
                        .build())))
                .build();

        factureTaxService.prepareForPersistedFacture(facture);
        totalsService.refreshPersistentTotals(facture);

        assertEquals("TVA_19", facture.getLignes().get(0).getTaxCode());
        assertEquals(TaxTreatment.TAXABLE, facture.getLignes().get(0).getTaxTreatment());
        assertMoney("100.000", facture.getMontantHT());
        assertMoney("19.000", facture.getTva());
        assertMoney("119.000", facture.getMontantTTC());
    }

    @Test
    void linePriceBasisSelectsTtcExtractionOrHtAddition() {
        ProductJpa product = new ProductJpa();
        product.setTaxCode("TVA_19");
        product.setTauxTva(null);
        when(productRepository.findById("product-ht")).thenReturn(Optional.of(product));
        when(productRepository.findById("product-ttc")).thenReturn(Optional.of(product));
        LigneFacture htLine = LigneFacture.builder()
                .produitId("product-ht")
                .quantite(1d)
                .prixUnitaire(new BigDecimal("100.000"))
                .prixTtcSaisi(Boolean.FALSE)
                .build();
        LigneFacture ttcLine = LigneFacture.builder()
                .produitId("product-ttc")
                .quantite(1d)
                .prixUnitaire(new BigDecimal("119.000"))
                .prixTtcSaisi(Boolean.TRUE)
                .build();
        Facture facture = Facture.builder()
                .type(TypeFacture.VENTE)
                .lignes(new ArrayList<>(List.of(htLine, ttcLine)))
                .build();

        factureTaxService.prepareForPersistedFacture(facture);
        totalsService.refreshPersistentTotals(facture);

        assertMoney("200.000", facture.getMontantHT());
        assertMoney("38.000", facture.getTva());
        assertMoney("238.000", facture.getMontantTTC());
        assertMoney("100.000", htLine.getNetHT());
        assertMoney("100.000", ttcLine.getNetHT());
        assertEquals(Boolean.FALSE, htLine.getTaxIncludedInPrice());
        assertEquals(Boolean.TRUE, ttcLine.getTaxIncludedInPrice());
    }

    @Test
    void refreshingAndSavingLegacyInvoiceLeavesHistoricalSnapshotsUntouched() {
        InvoiceMapper mapper = new InvoiceMapper();
        InvoiceJpa legacy = new InvoiceJpa();
        legacy.setId("legacy-invoice");
        legacy.setMontantHt(100.123);
        legacy.setTva(1.234);
        legacy.setMontantTtc(119.147);
        legacy.setTaxSummaryJson("[{\"taxCode\":\"EXO_0\",\"taxName\":\"Exonéré\","
                + "\"taxRate\":0.0,\"taxableBase\":100.123,\"taxAmount\":0.0,\"lineCount\":0}]");
        InvoiceLineJpa line = new InvoiceLineJpa();
        line.setNetHT(new BigDecimal("100.123"));

        Facture restored = mapper.toFacture(legacy, List.of(line), List.of(), List.of());
        totalsService.refreshPersistentTotals(restored);
        InvoiceJpa saved = mapper.toInvoiceJpa(restored);
        InvoiceLineJpa savedLine = mapper.toLineJpas(saved, restored.getLignes(),
                restored.isLegacyFinancialSnapshot()).get(0);

        assertMoney("100.123", restored.getMontantHT());
        assertMoney("1.234", restored.getTva());
        assertMoney("119.147", restored.getMontantTTC());
        assertEquals(legacy.getTaxSummaryJson(), saved.getTaxSummaryJson());
        assertNull(saved.getMontantHtExact());
        assertNull(saved.getTvaExact());
        assertNull(saved.getMontantTtcExact());
        assertNull(savedLine.getNetHtExact());
        assertNull(savedLine.getTaxTreatment());
    }

    private LigneFacture line(String taxCode, boolean applicable) {
        return line(taxCode, applicable, "10.000");
    }

    private LigneFacture line(String taxCode, boolean applicable, String price) {
        return LigneFacture.builder()
                .quantite(1d)
                .prixUnitaire(new BigDecimal(price))
                .prixTtcSaisi(Boolean.FALSE)
                .taxCode(taxCode)
                .tvaApplicable(applicable)
                .build();
    }

    private void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }
}
