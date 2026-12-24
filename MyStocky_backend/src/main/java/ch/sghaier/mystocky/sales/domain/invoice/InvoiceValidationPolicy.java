package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;

public class InvoiceValidationPolicy {
    public boolean isAlreadyValidated(Facture invoice) {
        if (invoice == null) throw new IllegalArgumentException("Facture obligatoire");
        return FactureStatus.VALIDEE.equals(invoice.getStatut());
    }

    public void assertPending(Facture invoice, String conflictMessage) {
        if (invoice == null) throw new IllegalArgumentException("Facture obligatoire");
        if (!FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException(conflictMessage);
        }
    }
}
