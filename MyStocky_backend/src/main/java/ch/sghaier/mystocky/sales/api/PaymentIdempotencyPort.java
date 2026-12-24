package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;

public interface PaymentIdempotencyPort {
    boolean hasProcessed(String idempotencyKey);
    void begin(String idempotencyKey, String invoiceId, Object request);
    void complete(String idempotencyKey, Facture invoice);
}
