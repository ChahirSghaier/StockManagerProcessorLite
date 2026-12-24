package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnEffectsPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnStockPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.api.LegacyPurchaseInvoiceReturnPort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnPolicy;
import java.time.LocalDateTime;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreateInvoiceReturnUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceReturnStockPort stock;
    private final InvoiceMutationSupportPort invoiceSupport;
    private final InvoiceSignaturePort signature;
    private final InvoiceReturnEffectsPort effects;
    private final LegacyPurchaseInvoiceReturnPort purchaseReturns;
    private final InvoiceReturnPolicy policy = new InvoiceReturnPolicy();

    public CreateInvoiceReturnUseCase(InvoiceRepositoryPort invoices, InvoiceReturnStockPort stock,
                                      InvoiceMutationSupportPort invoiceSupport, InvoiceSignaturePort signature,
                                      InvoiceReturnEffectsPort effects,
                                      LegacyPurchaseInvoiceReturnPort purchaseReturns) {
        this.invoices = invoices;
        this.stock = stock;
        this.invoiceSupport = invoiceSupport;
        this.signature = signature;
        this.effects = effects;
        this.purchaseReturns = purchaseReturns;
    }

    @Transactional
    public Facture execute(CreateInvoiceReturnCommand command) {
        validateCommand(command);
        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        if (isPurchase(invoice)) return purchaseReturns.createPurchaseReturn(command);

        LocalDateTime now = LocalDateTime.now();
        InvoiceReturnPolicy.CreatedReturn returned = policy.createSaleReturn(invoice, command.productId(),
                command.unit(), command.quantity(), command.lineIndex(), command.locationCode(),
                command.reason(), command.actorId(), UUID.randomUUID().toString(), now);

        stock.writeEntry(returned.productId(), returned.locationCode(), returned.quantity().doubleValue(),
                returned.unit(), "RETURN", returned.returnId(),
                "customer-return: invoice:" + invoice.getNumeroFacture() + " user:" + command.actorId());

        invoiceSupport.refreshNature(invoice);
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        Facture saved = invoices.save(invoice);
        effects.created(saved, command.actorId(), returned.quantity(), returned.unit(),
                returned.creditAmount(), returned.creditNumber());
        return saved;
    }

    private void validateCommand(CreateInvoiceReturnCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
    }

    private boolean isPurchase(Facture invoice) {
        return invoice.getType() != null && "ACHAT".equals(invoice.getType().name());
    }
}
