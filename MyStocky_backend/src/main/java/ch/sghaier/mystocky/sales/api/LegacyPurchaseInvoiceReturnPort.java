package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnCommand;
import ch.sghaier.mystocky.entities.facture.Facture;

public interface LegacyPurchaseInvoiceReturnPort {
    Facture createPurchaseReturn(CreateInvoiceReturnCommand command);

    Facture cancelPurchaseReturn(CancelInvoiceReturnCommand command);
}
