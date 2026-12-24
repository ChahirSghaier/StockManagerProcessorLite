package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.LegacyPurchaseInvoiceReturnPort;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.PurchaseInvoiceReturnService;
import org.springframework.stereotype.Component;

@Component
public class LegacyPurchaseInvoiceReturnAdapter implements LegacyPurchaseInvoiceReturnPort {
    private final PurchaseInvoiceReturnService purchaseReturns;

    public LegacyPurchaseInvoiceReturnAdapter(PurchaseInvoiceReturnService purchaseReturns) {
        this.purchaseReturns = purchaseReturns;
    }

    @Override
    public Facture createPurchaseReturn(CreateInvoiceReturnCommand command) {
        return purchaseReturns.create(command);
    }

    @Override
    public Facture cancelPurchaseReturn(CancelInvoiceReturnCommand command) {
        return purchaseReturns.cancel(command);
    }
}
