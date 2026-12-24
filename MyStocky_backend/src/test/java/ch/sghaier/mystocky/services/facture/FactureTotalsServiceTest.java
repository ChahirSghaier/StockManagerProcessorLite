package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.tax.TaxApplicationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FactureTotalsServiceTest {

    private JpaCompanySettingsRepository companySettingsRepository;
    private FactureTotalsService factureTotalsService;

    @BeforeEach
    void setUp() {
        companySettingsRepository = mock(JpaCompanySettingsRepository.class);
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        FiscalLocalizationRegistry registry = new FiscalLocalizationRegistry();
        TaxApplicationService taxApplicationService = new TaxApplicationService(registry, companySettingsRepository);
        factureTotalsService = new FactureTotalsService(taxApplicationService);
    }

    @Test
    void applyPersistentTotalsFromRequestShouldIgnoreRequestAmountsWhenLinesExist() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>(List.of(
                        LigneFacture.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit 1")
                                .quantite(2d)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("10.000"))
                                .sousTotal(BigDecimal.ONE)
                                .build()
                )))
                .build();

        CreateFactureRequest request = CreateFactureRequest.builder()
                .montantHT(new BigDecimal("99.000"))
                .tva(new BigDecimal("50.000"))
                .montantTTC(new BigDecimal("149.000"))
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit 1")
                                .quantite(2d)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("10.000"))
                                .sousTotal(BigDecimal.ONE)
                                .build()
                ))
                .build();

        factureTotalsService.applyPersistentTotalsFromRequest(facture, request);

        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("20.000")));
        assertEquals(0, facture.getTva().compareTo(new BigDecimal("3.80000")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("23.80000")));
        assertEquals(0, facture.getLignes().get(0).getSousTotal().compareTo(new BigDecimal("20.000")));
    }

    @Test
    void applyPersistentTotalsFromRequestShouldUseManualAmountsWhenInvoiceHasNoLines() {
        Facture facture = Facture.builder().lignes(new ArrayList<>()).build();

        CreateFactureRequest request = CreateFactureRequest.builder()
                .montantHT(new BigDecimal("120.000"))
                .tva(new BigDecimal("22.800"))
                .montantTTC(new BigDecimal("142.800"))
                .build();

        factureTotalsService.applyPersistentTotalsFromRequest(facture, request);

        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("120.000")));
        assertEquals(0, facture.getTva().compareTo(new BigDecimal("22.800")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("142.800")));
    }

    @Test
    void refreshPersistentTotalsShouldRecomputeExistingLineSubtotals() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>(List.of(
                        LigneFacture.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit 1")
                                .quantite(3d)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("7.500"))
                                .sousTotal(new BigDecimal("1.000"))
                                .build()
                )))
                .build();

        factureTotalsService.refreshPersistentTotals(facture);

        assertEquals(0, facture.getLignes().get(0).getSousTotal().compareTo(new BigDecimal("22.500")));
        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("22.500")));
        assertEquals(0, facture.getTva().compareTo(new BigDecimal("4.275")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("26.775")));
    }

    @Test
    void refreshPersistentTotalsShouldNormalizeManualInvoiceWithoutLines() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .montantHT(new BigDecimal("100.000"))
                .tva(null)
                .montantTTC(new BigDecimal("119.000"))
                .build();

        factureTotalsService.refreshPersistentTotals(facture);

        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("100.000")));
        assertEquals(0, facture.getTva().compareTo(new BigDecimal("19.000")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("119.000")));
    }

    @Test
    void recomputeShouldFillFullFinancialSnapshotForHtEnteredLine() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(3d)
                        .prixUnitaire(new BigDecimal("10.000"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.19"))
                        .prixTtcSaisi(Boolean.FALSE)
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        LigneFacture ligne = facture.getLignes().get(0);
        assertEquals(0, ligne.getPrixUnitHT().compareTo(new BigDecimal("10.00")));
        assertEquals(0, ligne.getGrossHT().compareTo(new BigDecimal("30.00")));
        assertEquals(0, ligne.getNetHT().compareTo(new BigDecimal("30.00")));
        assertEquals(0, ligne.getVatAmount().compareTo(new BigDecimal("5.70")));
        assertEquals(0, ligne.getTotalTTC().compareTo(new BigDecimal("35.70")));
        assertEquals(0, ligne.getSousTotal().compareTo(new BigDecimal("30.00")));
        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("30.00")));
        assertEquals(0, facture.getTva().compareTo(new BigDecimal("5.70")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("35.70")));
    }

    @Test
    void recomputeShouldDeriveHtFromTtcPriceWhenTtcPriceEntered() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(2d)
                        .prixUnitaire(new BigDecimal("11.90"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.19"))
                        .prixTtcSaisi(Boolean.TRUE)
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        LigneFacture ligne = facture.getLignes().get(0);
        assertEquals(0, ligne.getPrixUnitHT().compareTo(new BigDecimal("10.00")));
        assertEquals(0, ligne.getGrossHT().compareTo(new BigDecimal("20.00")));
        assertEquals(0, ligne.getNetHT().compareTo(new BigDecimal("20.00")));
        assertEquals(0, ligne.getVatAmount().compareTo(new BigDecimal("3.80")));
        assertEquals(0, ligne.getTotalTTC().compareTo(new BigDecimal("23.80")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("23.80")));
    }

    @Test
    void recomputeShouldCalculateLineWithoutDiscount() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(10d)
                        .prixUnitaire(new BigDecimal("10.000"))
                        .tvaApplicable(Boolean.FALSE)
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        LigneFacture ligne = facture.getLignes().get(0);
        assertEquals(0, ligne.getGrossHT().compareTo(new BigDecimal("100.00")));
        assertEquals(0, ligne.getNetHT().compareTo(new BigDecimal("100.00")));
        assertEquals(0, ligne.getVatAmount().compareTo(BigDecimal.ZERO.setScale(3)));
        assertEquals(0, ligne.getTotalTTC().compareTo(new BigDecimal("100.00")));
    }

    @Test
    void recomputeShouldCalculateLineWithTvaAndNoDiscount() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(5d)
                        .prixUnitaire(new BigDecimal("10.000"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.19"))
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        LigneFacture ligne = facture.getLignes().get(0);
        assertEquals(0, ligne.getGrossHT().compareTo(new BigDecimal("50.000")));
        assertEquals(0, ligne.getNetHT().compareTo(new BigDecimal("50.000")));
        assertEquals(0, ligne.getVatAmount().compareTo(new BigDecimal("9.500")));
        assertEquals(0, ligne.getTotalTTC().compareTo(new BigDecimal("59.500")));
    }

    @Test
    void recomputeShouldSumRoundedLineComponentsForHeaderTotals() {
        Facture facture = factureWithLines(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("0.33"))
                        .tvaApplicable(Boolean.FALSE)
                        .build(),
                LigneFacture.builder()
                        .produitId("prod-2")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("0.33"))
                        .tvaApplicable(Boolean.FALSE)
                        .build(),
                LigneFacture.builder()
                        .produitId("prod-3")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("0.34"))
                        .tvaApplicable(Boolean.FALSE)
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        assertEquals(0, facture.getMontantHT().compareTo(new BigDecimal("1.00")));
        assertEquals(0, facture.getTva().compareTo(BigDecimal.ZERO.setScale(2)));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("1.00")));
        assertEquals(0, facture.getLignes().get(0).getNetHT().compareTo(new BigDecimal("0.33")));
        assertEquals(0, facture.getLignes().get(1).getNetHT().compareTo(new BigDecimal("0.33")));
        assertEquals(0, facture.getLignes().get(2).getNetHT().compareTo(new BigDecimal("0.34")));
    }

    @Test
    void recomputeShouldRejectInvalidPercentageDiscount() {
        // S19.1: Discount removed from lines - no validation needed
    }

    @Test
    void recomputeShouldRoundResultsToThreeDecimals() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("10.12345"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.19"))
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        LigneFacture ligne = facture.getLignes().get(0);
        // scale() must be 3
        assertEquals(3, ligne.getGrossHT().scale());
        assertEquals(3, ligne.getNetHT().scale());
        assertEquals(3, ligne.getVatAmount().scale());
        assertEquals(3, ligne.getTotalTTC().scale());
    }

    @Test
    void recomputeShouldHandleRateGivenAsPercentByNormalizingToFraction() {
        Facture facture = factureWithLine(
                LigneFacture.builder()
                        .produitId("prod-1")
                        .quantite(1d)
                        .prixUnitaire(new BigDecimal("100.000"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("19"))
                        .prixTtcSaisi(Boolean.TRUE)
                        .build()
        );

        factureTotalsService.refreshPersistentTotals(facture);

        assertEquals(0, facture.getLignes().get(0).getPrixUnitHT().compareTo(new BigDecimal("84.034")));
        assertEquals(0, facture.getTauxTva().compareTo(new BigDecimal("0.19")));
    }

    private static Facture factureWithLine(LigneFacture ligne) {
        return factureWithLines(ligne);
    }

    private static Facture factureWithLines(LigneFacture... lignes) {
        return Facture.builder()
                .lignes(new ArrayList<>(List.of(lignes)))
                .build();
    }
}
