package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceMutationPolicy;
import ch.sghaier.mystocky.utilities.MoneyUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AddInvoiceLineUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;

    public AddInvoiceLineUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                 InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(AddInvoiceLineCommand command) {
        if (command == null || command.invoiceId() == null || command.line() == null) {
            throw new IllegalArgumentException("Ligne de facture obligatoire");
        }
        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        InvoiceMutationPolicy.assertEditable(invoice);
        InvoiceMutationPolicy.validateLineForType(invoice.getType(), command.line());
        LigneFacture line = command.line();
        if (line.getId() != null) {
            throw new IllegalArgumentException("Une nouvelle ligne ne peut pas porter une identité persistante existante");
        }
        support.enrichLines(List.of(line), invoice.getCurrencyCode());
        line.setSousTotal(MoneyUtils.mul(line.getPrixUnitaire(), line.getQuantite()));
        invoice.ajouterLigne(line);
        invoice.setLegacyFinancialSnapshot(false);
        support.prepareExisting(invoice);
        signature.refresh(invoice, command.actorId(), "FACTURE_WORKFLOW");
        return invoices.save(invoice);
    }
}
