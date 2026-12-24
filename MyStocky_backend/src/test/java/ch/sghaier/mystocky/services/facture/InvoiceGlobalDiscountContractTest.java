package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class InvoiceGlobalDiscountContractTest {

    @Test
    void discountReducesCollectibleAmountWithoutChangingGrossTtcOrVat() {
        Facture facture = Facture.builder()
                .statut(FactureStatus.VALIDEE)
                .montantHT(new BigDecimal("84.034"))
                .tva(new BigDecimal("15.966"))
                .montantTTC(new BigDecimal("100.000"))
                .remiseGlobale(new BigDecimal("10.000"))
                .build();

        assertEquals(new BigDecimal("100.000"), facture.getMontantTTC());
        assertEquals(new BigDecimal("15.966"), facture.getTva());
        assertEquals(new BigDecimal("90.000"), facture.netAEncaisser());
        assertEquals(new BigDecimal("90.000"), facture.getResteAPayer());

        facture.enregistrerPaiement("user", ModePaiement.ESPECES, new BigDecimal("90.000"));

        assertEquals(FactureStatus.PAYEE, facture.getStatut());
        assertEquals(new BigDecimal("100.000"), facture.getMontantTTC());
        assertEquals(new BigDecimal("15.966"), facture.getTva());
    }

    @Test
    void paymentCannotExceedNetCollectibleAmount() {
        Facture facture = Facture.builder()
                .statut(FactureStatus.VALIDEE)
                .montantTTC(new BigDecimal("100.000"))
                .remiseGlobale(new BigDecimal("10.000"))
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> facture.enregistrerPaiement("user", ModePaiement.ESPECES, new BigDecimal("90.001")));
        assertEquals(FactureStatus.VALIDEE, facture.getStatut());
    }

    @Test
    void pendingInvoiceCannotBePaidDirectlyAtDomainLevel() {
        Facture facture = Facture.builder()
                .statut(FactureStatus.EN_ATTENTE)
                .montantTTC(new BigDecimal("100.000"))
                .build();

        assertThrows(IllegalStateException.class,
                () -> facture.enregistrerPaiement("user", ModePaiement.ESPECES, new BigDecimal("100.000")));
        assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());
    }
}
