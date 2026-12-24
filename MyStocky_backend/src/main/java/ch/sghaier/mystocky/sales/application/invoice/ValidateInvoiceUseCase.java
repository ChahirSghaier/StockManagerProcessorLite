package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceValidationPolicy;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ValidateInvoiceUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;
    private final InvoiceValidationPolicy policy = new InvoiceValidationPolicy();

    public ValidateInvoiceUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                  InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(ValidateInvoiceCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }

        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        if (policy.isAlreadyValidated(invoice)) return invoice;
        policy.assertPending(invoice, support.pendingValidationError());

        support.prepareValidationSession(invoice, command.actorId(), command.admin());
        support.prepareExisting(invoice);
        if (TypeFacture.VENTE.equals(invoice.getType())) {
            support.validateSaleBeforePayment(invoice, command.actorId());
        } else if (TypeFacture.ACHAT.equals(invoice.getType())) {
            support.processPurchaseStock(invoice, command.actorId());
        } else {
            throw new IllegalArgumentException("Type de facture non pris en charge pour la validation");
        }

        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW_VALIDATION");
        return invoices.save(invoice);
    }
}
