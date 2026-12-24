package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnEffectsPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnLocationPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnStockPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.api.LegacyPurchaseInvoiceReturnPort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnPolicy;
import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CancelInvoiceReturnUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceReturnStockPort stock;
    private final InvoiceReturnLocationPort locations;
    private final InvoiceMutationSupportPort invoiceSupport;
    private final InvoiceSignaturePort signature;
    private final InvoiceReturnEffectsPort effects;
    private final LegacyPurchaseInvoiceReturnPort purchaseReturns;
    private final InvoiceReturnPolicy policy = new InvoiceReturnPolicy();

    public CancelInvoiceReturnUseCase(InvoiceRepositoryPort invoices, InvoiceReturnStockPort stock,
                                      InvoiceReturnLocationPort locations,
                                      InvoiceMutationSupportPort invoiceSupport,
                                      InvoiceSignaturePort signature, InvoiceReturnEffectsPort effects,
                                      LegacyPurchaseInvoiceReturnPort purchaseReturns) {
        this.invoices = invoices;
        this.stock = stock;
        this.locations = locations;
        this.invoiceSupport = invoiceSupport;
        this.signature = signature;
        this.effects = effects;
        this.purchaseReturns = purchaseReturns;
    }

    @Transactional
    public Facture execute(CancelInvoiceReturnCommand command) {
        validateCommand(command);
        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        if (isPurchase(invoice)) return purchaseReturns.cancelPurchaseReturn(command);

        LocalDateTime now = LocalDateTime.now();
        InvoiceReturnPolicy.CancelledReturn returned = policy.cancelSaleReturn(invoice, command.returnId(),
                command.reason(), command.actorId(), now);
        String location = locations.resolveCancellationLocation(returned.locationCode());
        stock.writeExit(returned.productId(), location, returned.quantity().doubleValue(), returned.unit(),
                "RETURN_CANCELLATION", returned.returnId(),
                "customer-return-cancel: invoice:" + invoice.getNumeroFacture() + " user:" + command.actorId());

        invoiceSupport.refreshNature(invoice);
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        Facture saved = invoices.save(invoice);
        effects.cancelled(saved, command.actorId(), returned.quantity(), returned.unit(), returned.reason());
        return saved;
    }

    private void validateCommand(CancelInvoiceReturnCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
    }

    private boolean isPurchase(Facture invoice) {
        return invoice.getType() != null && "ACHAT".equals(invoice.getType().name());
    }
}
