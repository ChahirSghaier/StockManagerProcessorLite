package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockPort;
import ch.sghaier.mystocky.entities.facture.Facture;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AchatProcessor implements FactureProcessor {

    private final InvoiceStockPort invoiceStockPort;

    @Override
    public TypeFacture getType() {
        return TypeFacture.ACHAT;
    }

    @Override
    public void process(Facture facture, String userId) {
        if (facture.getLignes() != null && !facture.getLignes().isEmpty()) {
            invoiceStockPort.applyInvoiceStockSync(null, invoiceStockPort.snapshot(facture), userId);
        }

        facture.marquerCommeValidee(userId);
    }
}
