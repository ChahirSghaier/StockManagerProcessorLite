package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceMutationPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RemoveInvoiceLineUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;

    public RemoveInvoiceLineUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                    InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(RemoveInvoiceLineCommand command) {
        if (command == null || command.invoiceId() == null) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        InvoiceMutationPolicy.assertEditable(invoice);
        if (invoice.getLignes() == null || command.index() < 0 || command.index() >= invoice.getLignes().size()) {
            throw new NotFoundException("Ligne facture introuvable : index " + command.index());
        }
        invoice.supprimerLigne(command.index());
        invoice.setLegacyFinancialSnapshot(false);
        support.prepareExisting(invoice);
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        return invoices.save(invoice);
    }
}
