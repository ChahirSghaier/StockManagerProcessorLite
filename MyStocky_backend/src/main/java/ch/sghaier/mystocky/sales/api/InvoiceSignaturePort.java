package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;

public interface InvoiceSignaturePort {
    void refresh(Facture invoice, String actorId, String context);
}
