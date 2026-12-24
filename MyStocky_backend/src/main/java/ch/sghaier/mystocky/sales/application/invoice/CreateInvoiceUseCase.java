package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceMutationPolicy;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreateInvoiceUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;

    public CreateInvoiceUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(CreateInvoiceCommand command) {
        if (command == null || command.draft() == null) throw new IllegalArgumentException("Requete facture obligatoire");
        Facture invoice = command.draft();
        if (invoice.getType() == null) invoice.setType(TypeFacture.VENTE);
        support.resolveCustomer(invoice);
        InvoiceMutationPolicy.validateDraft(invoice);
        invoice.setNumeroFacture(support.resolveNumberForCreate(
                invoice.getType(), invoice.getDateEmission(), invoice.getNumeroFacture()));
        ensureUniqueNumber(invoice.getNumeroFacture());
        invoice.setAgentId(command.actorId());
        support.enrichLines(invoice.getLignes(), invoice.getCurrencyCode());
        support.resolveSupplier(invoice, invoice.getFournisseurId());
        support.resolveSession(invoice, command.actorId(), command.pending(), command.admin());
        support.prepareRequest(invoice, command.amountHt(), command.tax(), command.amountTtc());
        support.refreshNature(invoice);

        if (!command.pending()) {
            if (TypeFacture.ACHAT.equals(invoice.getType())) {
                support.processPurchaseStock(invoice, command.actorId());
            } else {
                support.validateSaleBeforePayment(invoice, command.actorId());
            }
        }
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        Facture saved = invoices.save(invoice);
        support.recordSaleIfNeeded(saved, command.actorId());
        return saved;
    }

    private void ensureUniqueNumber(String number) {
        invoices.findByNumeroFactureIgnoreCase(number).ifPresent(existing -> {
            throw new ConflictException("Numero de facture deja utilise : " + number);
        });
    }
}
