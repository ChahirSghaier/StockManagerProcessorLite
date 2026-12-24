package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.services.facture.FactureDigitalSignatureService;
import org.springframework.stereotype.Component;

@Component
public class InvoiceSignatureAdapter implements InvoiceSignaturePort {
    private final FactureDigitalSignatureService signatures;

    public InvoiceSignatureAdapter(FactureDigitalSignatureService signatures) {
        this.signatures = signatures;
    }

    @Override
    public void refresh(Facture invoice, String actorId, String context) {
        signatures.refreshSignature(invoice, actorId, context);
    }
}
