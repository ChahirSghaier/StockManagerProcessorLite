package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceRefundPolicy;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnPolicy;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class InvoicePaymentReturnCharacterizationTest {

    @Test
    void unpaidPartialAndCompletePaymentsUseMillimeTotalsAndSuccessivePaymentHistory() {
        Facture invoice = Facture.builder()
                .statut(FactureStatus.VALIDEE)
                .montantTTC(new BigDecimal("119.003"))
                .remiseGlobale(new BigDecimal("9.000"))
                .montantPaye(BigDecimal.ZERO)
                .lignes(new ArrayList<>())
                .build();

        assertMoney("110.003", invoice.netAEncaisser());
        assertMoney("110.003", invoice.getResteAPayer());

        invoice.enregistrerPaiement("cashier", ModePaiement.ESPECES, new BigDecimal("50.001"));
        assertEquals(FactureStatus.PARTIELLEMENT_PAYEE, invoice.getStatut());
        assertMoney("50.001", invoice.getMontantPaye());
        assertMoney("60.002", invoice.getResteAPayer());
        assertMoney("50.001", invoice.totalPaid());

        invoice.enregistrerPaiement("cashier", ModePaiement.CARTE_BANCAIRE, new BigDecimal("60.002"));
        assertEquals(FactureStatus.PAYEE, invoice.getStatut());
        assertMoney("110.003", invoice.getMontantPaye());
        assertMoney("0.000", invoice.getResteAPayer());
        assertMoney("110.003", invoice.totalPaid());
        assertEquals(2, invoice.getHistoriquePaiements().size());
    }

    @Test
    void paymentAndRefundArithmeticKeepsLargeMillimeAmountsExact() {
        BigDecimal total = new BigDecimal("9007199254740993.001");
        Facture invoice = Facture.builder()
                .statut(FactureStatus.VALIDEE)
                .montantTTC(total)
                .montantPaye(BigDecimal.ZERO)
                .lignes(new ArrayList<>())
                .build();

        invoice.enregistrerPaiement("cashier", ModePaiement.ESPECES, new BigDecimal("9007199254740992.001"));
        assertMoney("1.000", invoice.getResteAPayer());
        assertMoney("9007199254740992.001", invoice.totalPaid());

        invoice.setStatut(FactureStatus.ANNULEE);
        invoice.setHistoriqueRemboursements(new ArrayList<>());
        InvoiceRefundPolicy refundPolicy = new InvoiceRefundPolicy();
        refundPolicy.assertCanRefund(invoice, new BigDecimal("9007199254740992.000"));
        invoice.getHistoriqueRemboursements().add(RemboursementFacture.builder()
                .montant(new BigDecimal("9007199254740992.000"))
                .dateRemboursement(LocalDateTime.now())
                .build());
        refundPolicy.assertCanRefund(invoice, new BigDecimal("0.001"));
        invoice.getHistoriqueRemboursements().add(RemboursementFacture.builder()
                .montant(new BigDecimal("0.001"))
                .dateRemboursement(LocalDateTime.now())
                .build());
        assertMoney("0.000", invoice.remainingToRefund());
    }

    @Test
    void multipleTtcAndHtReturnsRoundEachCalculatedReturnToMillimes() {
        Facture invoice = Facture.builder()
                .statut(FactureStatus.VALIDEE)
                .montantTTC(new BigDecimal("1.194"))
                .montantPaye(new BigDecimal("1.194"))
                .historiqueRetours(new ArrayList<>())
                .historiqueRemboursements(new ArrayList<>())
                .lignes(new ArrayList<>(List.of(
                        line("ht-product", "0.001", 4d, false),
                        line("ttc-product", "1.190", 2d, true)
                )))
                .build();
        InvoiceReturnPolicy returnPolicy = new InvoiceReturnPolicy();

        returnPolicy.createSaleReturn(invoice, "ht-product", "piece", new BigDecimal("3"),
                0, "location", null, "cashier", "return-ht", LocalDateTime.now());
        returnPolicy.createSaleReturn(invoice, "ttc-product", "piece", BigDecimal.ONE,
                1, "location", null, "cashier", "return-ttc", LocalDateTime.now());

        assertMoney("0.003", invoice.getHistoriqueRetours().get(0).getMontantHtRetour());
        assertMoney("0.001", invoice.getHistoriqueRetours().get(0).getMontantTvaRetour());
        assertMoney("0.004", invoice.getHistoriqueRetours().get(0).getMontantTtcRetour());
        assertMoney("1.000", invoice.getHistoriqueRetours().get(1).getMontantHtRetour());
        assertMoney("0.190", invoice.getHistoriqueRetours().get(1).getMontantTvaRetour());
        assertMoney("1.190", invoice.getHistoriqueRetours().get(1).getMontantTtcRetour());
        assertMoney("1.194", invoice.getHistoriqueRetours().stream()
                .map(returned -> returned.getMontantTtcRetour())
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        assertMoney("0.004", invoice.getHistoriqueRetours().get(0).getMontantAvoir());
        assertMoney("1.190", invoice.getHistoriqueRetours().get(1).getMontantAvoir());
        assertMoney("0.000", invoice.getHistoriqueRemboursements().stream()
                .map(RemboursementFacture::getMontant)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    private LigneFacture line(String productId, String unitPrice, Double quantity, boolean ttc) {
        return LigneFacture.builder()
                .produitId(productId)
                .nomProduit(productId)
                .unite("piece")
                .quantite(quantity)
                .prixUnitaire(new BigDecimal(unitPrice))
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.190"))
                .prixTtcSaisi(ttc)
                .build();
    }

    private void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual));
    }
}
