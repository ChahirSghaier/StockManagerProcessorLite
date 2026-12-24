package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoicePaymentLedgerPort;
import ch.sghaier.mystocky.sales.api.InvoicePaymentSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.PaymentIdempotencyPort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceRefundPolicy;
import java.time.LocalDateTime;
import java.util.ArrayList;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RefundPaymentUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoicePaymentLedgerPort ledger;
    private final InvoicePaymentSupportPort support;
    private final PaymentIdempotencyPort idempotency;
    private final InvoiceRefundPolicy policy = new InvoiceRefundPolicy();

    public RefundPaymentUseCase(InvoiceRepositoryPort invoices, InvoicePaymentLedgerPort ledger,
                                InvoicePaymentSupportPort support, PaymentIdempotencyPort idempotency) {
        this.invoices = invoices;
        this.ledger = ledger;
        this.support = support;
        this.idempotency = idempotency;
    }

    @Transactional
    public Facture execute(RefundPaymentCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
        if (command.mode() == null) throw new IllegalArgumentException("Mode de paiement obligatoire");

        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        invoice.setHistoriqueRemboursements(new ArrayList<>(ledger.findRefunds(command.invoiceId())));
        policy.assertInvoiceCancelled(invoice);

        String key = command.idempotencyKey();
        if (hasKey(key) && idempotency.hasProcessed(key)) return invoice;
        if (hasKey(key)) idempotency.begin(key, command.invoiceId(), command);
        java.math.BigDecimal amount = support.normalizeAmount(command.amount());
        policy.assertAmountAvailable(invoice, amount);

        LocalDateTime recordedAt = LocalDateTime.now();
        RemboursementFacture refund = RemboursementFacture.builder()
                .userId(command.actorId())
                .modePaiement(command.mode())
                .montant(amount)
                .dateRemboursement(recordedAt)
                .idempotencyKey(key)
                .reference(command.reference())
                .build();
        invoice.getHistoriqueRemboursements().add(refund);
        ledger.recordRefund(command.invoiceId(), amount, command.mode(), command.reference(), recordedAt);
        support.recordRefund(command.actorId(), amount);

        Facture saved = invoices.save(invoice);
        saved.setHistoriqueRemboursements(invoice.getHistoriqueRemboursements());
        if (hasKey(key)) idempotency.complete(key, saved);
        return saved;
    }

    private boolean hasKey(String key) {
        return key != null && !key.isBlank();
    }
}
