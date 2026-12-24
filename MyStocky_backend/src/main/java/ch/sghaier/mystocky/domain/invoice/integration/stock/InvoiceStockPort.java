package ch.sghaier.mystocky.domain.invoice.integration.stock;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.services.facture.FactureStockState;

public interface InvoiceStockPort {

    FactureStockState snapshot(Facture facture);

    void applyInvoiceStockSync(FactureStockState before, FactureStockState after, String userId);

    void applyCancellationStockSync(Facture facture, String userId);
}
