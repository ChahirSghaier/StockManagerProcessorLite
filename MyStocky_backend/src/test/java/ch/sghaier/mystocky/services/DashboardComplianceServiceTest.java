package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.dto.dashboard.SettlementPriorityInvoiceResponse;
import ch.sghaier.mystocky.dto.dashboard.EInvoiceComplianceHealthResponse;
import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;


import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardComplianceServiceTest {

    @Mock
    private InvoiceQueryService invoiceQueryService;

    @Mock
    private DashboardOptimizationSettingsService dashboardOptimizationSettingsService;

    @InjectMocks
    private DashboardComplianceService service;


    @Test
    void getEInvoiceComplianceHealthShouldIncludeDigitalSignatureCoverage() {
        Facture signedInvoice = Facture.builder()
                .id("fac-signed")
                .numeroFacture("INV-SIGNED")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.PAYEE)
                .dateCreation(LocalDateTime.now())
                .eInvoiceSignatureData(EInvoiceSignatureData.builder()
                        .digitalSignatureApplied(true)
                        .digitalSignatureVerified(true)
                        .signatureValue("sig-value")
                        .build())
                .build();

        Facture unsignedInvoice = Facture.builder()
                .id("fac-unsigned")
                .numeroFacture("INV-UNSIGNED")
                .type(TypeFacture.ACHAT)
                .statut(FactureStatus.EN_ATTENTE)
                .dateCreation(LocalDateTime.now())
                .build();

        when(invoiceQueryService.loadFacturesSince(
                any(LocalDateTime.class),
                anyInt()
        )).thenReturn(List.of(signedInvoice, unsignedInvoice));

        EInvoiceComplianceHealthResponse response = service.getEInvoiceComplianceHealth();

        assertNotNull(response);
        assertNotNull(response.getTotals());
        assertEquals(1L, response.getTotals().getDigitallySigned());
        assertTrue(response.getChecks().stream().anyMatch(check -> "digital-signature".equals(check.getKey())));
    }
    @Test
    void getSettlementPrioritiesShouldUseConfigurableScoring() {
        Facture facture = Facture.builder()
                .id("fac-1")
                .numeroFacture("INV-001")
                .fournisseur("Fournisseur A")
                .type(TypeFacture.ACHAT)
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(BigDecimal.ZERO)
                .dateEmission(LocalDate.now().minusDays(40))
                .dateCreation(LocalDateTime.now())
                .build();

        when(invoiceQueryService.loadFacturesSince(
                any(LocalDateTime.class),
                anyInt()
        )).thenReturn(List.of(facture));

        DashboardOptimizationSettingsJpa settings = new DashboardOptimizationSettingsJpa();
        settings.setId(DashboardOptimizationSettingsJpa.DEFAULT_ID);
        settings.setSettlementAmountScoreCap(10d);
        settings.setSettlementOverdueScorePerDay(1d);
        settings.setSettlementOverdueScoreCap(10d);
        settings.setSettlementStatusEnAttenteScore(5d);
        settings.setSettlementStatusPartiallyPaidScore(4d);
        settings.setSettlementStatusValidatedScore(3d);
        settings.setSettlementStatusOtherScore(1d);
        settings.setSettlementMissingDocumentPenalty(20d);
        settings.setSettlementThresholdCritique(50);
        settings.setSettlementThresholdHaute(30);
        settings.setSettlementThresholdMoyenne(15);
        when(dashboardOptimizationSettingsService.getOrCreateDefault()).thenReturn(settings);

        List<SettlementPriorityInvoiceResponse> priorities = service.getSettlementPriorities(5);

        assertNotNull(priorities);
        assertEquals(1, priorities.size());

        SettlementPriorityInvoiceResponse item = priorities.get(0);
        assertEquals("INV-001", item.getInvoiceNumber());
        assertEquals(45, item.getPriorityScore());
        assertEquals("haute", item.getPriorityLevel());
        assertFalse(item.isHasDocument());
    }

    @Test
    void getSettlementPrioritiesShouldApplyPeriodFilter() {
        Facture oldInvoice = Facture.builder()
                .id("fac-old")
                .numeroFacture("INV-OLD")
                .fournisseur("Fournisseur Old")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .montantPaye(BigDecimal.ZERO)
                .dateCreation(LocalDateTime.now().minusDays(45))
                .dateEmission(LocalDate.now().minusDays(45))
                .build();

        Facture recentInvoice = Facture.builder()
                .id("fac-recent")
                .numeroFacture("INV-RECENT")
                .fournisseur("Fournisseur Recent")
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("200.000"))
                .montantPaye(BigDecimal.ZERO)
                .dateCreation(LocalDateTime.now().minusDays(2))
                .dateEmission(LocalDate.now().minusDays(2))
                .build();

        when(invoiceQueryService.loadFacturesSince(
                any(LocalDateTime.class),
                anyInt()
        )).thenReturn(List.of(oldInvoice, recentInvoice));

        DashboardOptimizationSettingsJpa settings = new DashboardOptimizationSettingsJpa();
        settings.setId(DashboardOptimizationSettingsJpa.DEFAULT_ID);
        when(dashboardOptimizationSettingsService.getOrCreateDefault()).thenReturn(settings);

        List<SettlementPriorityInvoiceResponse> priorities = service.getSettlementPriorities(5, "7d");

        assertNotNull(priorities);
        assertEquals(1, priorities.size());
        assertEquals("INV-RECENT", priorities.get(0).getInvoiceNumber());
    }
}
