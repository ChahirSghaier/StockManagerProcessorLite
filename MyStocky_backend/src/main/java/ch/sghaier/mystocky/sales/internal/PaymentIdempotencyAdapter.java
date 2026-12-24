package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.PaymentIdempotencyPort;
import ch.sghaier.mystocky.services.facture.FactureMapper;
import ch.sghaier.mystocky.services.facture.IdempotencyService;
import org.springframework.stereotype.Component;

@Component
public class PaymentIdempotencyAdapter implements PaymentIdempotencyPort {
    private final IdempotencyService idempotency;

    public PaymentIdempotencyAdapter(IdempotencyService idempotency) {
        this.idempotency = idempotency;
    }

    @Override public boolean hasProcessed(String key) { return idempotency.getCachedResponse(key).isPresent(); }

    @Override public void begin(String key, String invoiceId, Object request) {
        idempotency.createPending(key, invoiceId, request);
    }

    @Override public void complete(String key, Facture invoice) {
        idempotency.markProcessed(key, FactureMapper.toResponse(invoice));
    }
}
