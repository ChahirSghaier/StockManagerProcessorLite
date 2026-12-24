package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;

public class InvoiceCancellationPolicy {
    public void assertCanCancel(Facture invoice, String conflictMessage) {
        if (invoice == null) throw new IllegalArgumentException("Facture obligatoire");
        if (FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException(conflictMessage);
        }
    }
}
