package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import java.math.BigDecimal;

public class InvoiceRefundPolicy {
    public void assertCanRefund(Facture invoice, BigDecimal amount) {
        assertInvoiceCancelled(invoice);
        assertAmountAvailable(invoice, amount);
    }

    public void assertInvoiceCancelled(Facture invoice) {
        if (invoice == null) throw new IllegalArgumentException("Facture obligatoire");
        if (!FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException("La facture doit etre ANNULEE pour pouvoir etre remboursée");
        }
    }

    public void assertAmountAvailable(Facture invoice, BigDecimal amount) {
        if (amount == null || amount.signum() <= 0) {
            throw new IllegalArgumentException("Le montant du remboursement doit etre superieur a 0");
        }
        BigDecimal available = invoice.remainingToRefund();
        if (amount.compareTo(available) > 0) {
            throw new ConflictException("Le montant du remboursement depasse le solde remboursable ("
                    + available + ")");
        }
    }
}
