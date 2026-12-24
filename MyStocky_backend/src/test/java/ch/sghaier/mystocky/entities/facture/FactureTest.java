package ch.sghaier.mystocky.entities.facture;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;

class FactureTest {

    @Test
    void testTotalPaid_WithPaiements() {
        Facture facture = new Facture();
        facture.setHistoriquePaiements(List.of(
                PaiementFacture.builder().montant(new BigDecimal("10.50")).build(),
                PaiementFacture.builder().montant(new BigDecimal("20.00")).build()
        ));

        assertEquals(new BigDecimal("30.50"), facture.totalPaid());
    }

    @Test
    void testTotalPaid_FallbackToMontantPaye() {
        Facture facture = new Facture();
        facture.setMontantPaye(new BigDecimal("50.00"));
        // No historiquePaiements

        assertEquals(new BigDecimal("50.00"), facture.totalPaid());
    }

    @Test
    void testTotalRefunded_WithRemboursements() {
        Facture facture = new Facture();
        facture.setHistoriqueRemboursements(List.of(
                RemboursementFacture.builder().montant(new BigDecimal("5.00")).build(),
                RemboursementFacture.builder().montant(new BigDecimal("15.50")).build()
        ));

        assertEquals(new BigDecimal("20.50"), facture.totalRefunded());
    }

    @Test
    void testTotalRefunded_Empty() {
        Facture facture = new Facture();
        assertEquals(BigDecimal.ZERO, facture.totalRefunded());
    }

    @Test
    void testRemainingToRefund() {
        Facture facture = new Facture();
        facture.setHistoriquePaiements(List.of(
                PaiementFacture.builder().montant(new BigDecimal("100.00")).build()
        ));
        facture.setHistoriqueRemboursements(List.of(
                RemboursementFacture.builder().montant(new BigDecimal("30.00")).build()
        ));

        assertEquals(new BigDecimal("70.00"), facture.remainingToRefund());
    }
}
