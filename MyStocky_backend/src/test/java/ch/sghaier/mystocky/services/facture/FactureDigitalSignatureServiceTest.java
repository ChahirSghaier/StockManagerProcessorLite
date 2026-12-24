package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.UiConfigService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FactureDigitalSignatureServiceTest {

    @Mock
    private UiConfigService uiConfigService;

    @InjectMocks
    private FactureDigitalSignatureService service;

    @Test
    void refreshSignatureShouldApplySignatureWhenDigitalModeEnabled() {
        UiConfigJpa config = new UiConfigJpa();
        UiConfigJpa.EnterpriseSignatureConfigJpa signature = new UiConfigJpa.EnterpriseSignatureConfigJpa();
        signature.setDigitalSignatureEnabled(true);
        signature.setDigitalSignatureProvider("TUNTRUST");
        signature.setDigitalCertificateAlias("cert-prod");
        config.setEnterpriseSignature(signature);
        when(uiConfigService.getOrCreateDefault()).thenReturn(config);

        Facture facture = buildFacture();
        facture.setDocumentScanne("pdf-content".getBytes());

        service.refreshSignature(facture, "admin-1", "TEST_SIGNATURE");

        assertNotNull(facture.getEInvoiceSignatureData());
        assertTrue(Boolean.TRUE.equals(facture.getEInvoiceSignatureData().getDigitalSignatureApplied()));
        assertTrue(Boolean.TRUE.equals(facture.getEInvoiceSignatureData().getDigitalSignatureVerified()));
        assertNotNull(facture.getEInvoiceSignatureData().getSignatureValue());
        assertNotNull(facture.getEInvoiceSignatureData().getPayloadHash());
        assertNotNull(facture.getEInvoiceSignatureData().getDocumentHash());
        assertEquals("TUNTRUST", facture.getEInvoiceSignatureData().getDigitalSignatureProvider());
    }

    @Test
    void refreshSignatureShouldStayNonBlockingWhenDisabled() {
        UiConfigJpa config = new UiConfigJpa();
        UiConfigJpa.EnterpriseSignatureConfigJpa signature = new UiConfigJpa.EnterpriseSignatureConfigJpa();
        signature.setDigitalSignatureEnabled(false);
        signature.setDigitalSignatureProvider("TUNTRUST");
        config.setEnterpriseSignature(signature);
        when(uiConfigService.getOrCreateDefault()).thenReturn(config);

        Facture facture = buildFacture();

        service.refreshSignature(facture, "admin-1", "TEST_SIGNATURE");

        assertNotNull(facture.getEInvoiceSignatureData());
        assertFalse(Boolean.TRUE.equals(facture.getEInvoiceSignatureData().getDigitalSignatureApplied()));
        assertFalse(Boolean.TRUE.equals(facture.getEInvoiceSignatureData().getDigitalSignatureVerified()));
        assertEquals("Signature numerique desactivee par configuration admin.", facture.getEInvoiceSignatureData().getStatusMessage());
    }

    private Facture buildFacture() {
        return Facture.builder()
                .id("fac-1")
                .type(TypeFacture.VENTE)
                .numeroFacture("INV-2026-0001")
                .fournisseur("Client Test")
                .dateEmission(LocalDate.of(2026, 3, 3))
                .lignes(List.of(
                        LigneFacture.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit A")
                                .quantite(2d)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("5.500"))
                                .sousTotal(new BigDecimal("11.000"))
                                .build()
                ))
                .montantHT(new BigDecimal("11.000"))
                .tva(new BigDecimal("2.090"))
                .montantTTC(new BigDecimal("13.090"))
                .build();
    }
}
