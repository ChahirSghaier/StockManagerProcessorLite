package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceCancellationPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CancelInvoiceUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;
    private final InvoiceCancellationPolicy policy = new InvoiceCancellationPolicy();

    public CancelInvoiceUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(CancelInvoiceCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }

        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        policy.assertCanCancel(invoice, support.alreadyCancelledInvoiceError());

        support.applyCancellationStockSync(invoice, command.actorId());
        invoice.annuler(command.actorId(), command.motif());
        support.refreshNature(invoice);
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        return invoices.save(invoice);
    }
}
