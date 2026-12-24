package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.GlobalDiscountPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ApplyGlobalDiscountUseCase {
    private final FactureRepository invoices;
    private final InvoiceSignaturePort invoiceSignature;
    private final GlobalDiscountPolicy policy = new GlobalDiscountPolicy();

    public ApplyGlobalDiscountUseCase(FactureRepository invoices, InvoiceSignaturePort invoiceSignature) {
        this.invoices = invoices;
        this.invoiceSignature = invoiceSignature;
    }

    @Transactional
    public Facture execute(ApplyGlobalDiscountCommand command) {
        if (command == null || command.invoiceId() == null) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }

        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        policy.apply(invoice, command.amount());
        invoiceSignature.refresh(invoice, command.actorId(), "FACTURE_GLOBAL_DISCOUNT");
        return invoices.save(invoice);
    }
}
