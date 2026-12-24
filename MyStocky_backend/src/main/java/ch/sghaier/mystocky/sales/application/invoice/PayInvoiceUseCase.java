package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoicePaymentLedgerPort;
import ch.sghaier.mystocky.sales.api.InvoicePaymentSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.api.PaymentIdempotencyPort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoicePaymentPolicy;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PayInvoiceUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoicePaymentLedgerPort ledger;
    private final PaymentIdempotencyPort idempotency;
    private final InvoicePaymentSupportPort support;
    private final InvoiceSignaturePort signatures;
    private final InvoicePaymentPolicy policy = new InvoicePaymentPolicy();

    public PayInvoiceUseCase(InvoiceRepositoryPort invoices, InvoicePaymentLedgerPort ledger,
                             PaymentIdempotencyPort idempotency, InvoicePaymentSupportPort support,
                             InvoiceSignaturePort signatures) {
        this.invoices = invoices;
        this.ledger = ledger;
        this.idempotency = idempotency;
        this.support = support;
        this.signatures = signatures;
    }

    @Transactional
    public Facture execute(PayInvoiceCommand command) {
        if (command == null || command.invoiceId() == null || command.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
        Facture invoice = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        if (FactureStatus.PAYEE.equals(invoice.getStatut())) {
            return invoice;
        }

        boolean admin = support.isAdmin();
        policy.assertPendingCanBePrepared(invoice, admin);
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            support.preparePendingSaleForAdminPayment(invoice, command.actorId());
        }

        String key = command.idempotencyKey();
        if (hasKey(key)) {
            if (idempotency.hasProcessed(key)) {
                return invoice;
            }
            idempotency.begin(key, command.invoiceId(), command);
        }

        policy.assertPayable(invoice);
        if (ch.sghaier.mystocky.services.facture.TypeFacture.VENTE.equals(invoice.getType())) {
            support.validateSalePaymentSession(command.actorId(), invoice.getSessionId());
        }
        policy.validateRequest(invoice, command.mode(), command.amount(), command.reference(), command.dueDate());

        BigDecimal amount = support.normalizeAmount(command.amount());
        BigDecimal remaining = support.normalizeAmount(invoice.getResteAPayer());
        policy.assertWithinRemaining(amount, remaining, support.currencyCode());

        recordPayment(invoice, command, amount);
        Facture saved = persist(invoice, command.actorId());
        if (hasKey(key)) idempotency.complete(key, saved);
        afterPayment(saved, command.actorId(), amount);
        return saved;
    }

    @Transactional
    public Facture executeBatch(PayInvoiceBatchCommand batch) {
        if (batch == null || batch.invoiceId() == null || batch.invoiceId().isBlank()) {
            throw new IllegalArgumentException("Identifiant facture obligatoire");
        }
        if (batch.payments() == null || batch.payments().isEmpty()) {
            throw new IllegalArgumentException("Liste des paiements obligatoire");
        }
        if (batch.payments().size() > 12) {
            throw new IllegalArgumentException("Maximum 12 reglements par validation POS");
        }

        Facture invoice = invoices.findById(batch.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + batch.invoiceId()));
        List<PayInvoiceCommand> toProcess = new ArrayList<>();
        Set<String> keysInBatch = new HashSet<>();
        for (PayInvoiceCommand payment : batch.payments()) {
            if (payment == null
                    || !batch.invoiceId().equals(payment.invoiceId())
                    || !java.util.Objects.equals(batch.actorId(), payment.actorId())) {
                throw new IllegalArgumentException("Paiement batch incoherent");
            }
            String key = payment.idempotencyKey();
            if (hasKey(key) && !keysInBatch.add(key)) {
                throw new ConflictException("Cle d'idempotence dupliquee dans le batch");
            }
            if (!hasKey(key) || !idempotency.hasProcessed(key)) toProcess.add(payment);
        }
        if (toProcess.isEmpty()) return invoice;

        boolean admin = support.isAdmin();
        policy.assertPendingCanBePrepared(invoice, admin);
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            support.preparePendingSaleForAdminPayment(invoice, batch.actorId());
        }
        policy.assertPayable(invoice);
        if (ch.sghaier.mystocky.services.facture.TypeFacture.VENTE.equals(invoice.getType())) {
            support.validateSalePaymentSession(batch.actorId(), invoice.getSessionId());
        }

        List<PaymentToApply> validated = new ArrayList<>();
        BigDecimal batchAmount = BigDecimal.ZERO;
        for (PayInvoiceCommand payment : toProcess) {
            policy.validateRequest(invoice, payment.mode(), payment.amount(), payment.reference(), payment.dueDate());
            BigDecimal amount = support.normalizeAmount(payment.amount());
            validated.add(new PaymentToApply(payment, amount));
            batchAmount = batchAmount.add(amount);
        }
        BigDecimal remaining = support.normalizeAmount(invoice.getResteAPayer());
        policy.assertWithinRemaining(batchAmount, remaining, support.currencyCode());

        for (PaymentToApply payment : validated) {
            if (hasKey(payment.command().idempotencyKey())) {
                idempotency.begin(payment.command().idempotencyKey(), batch.invoiceId(), payment.command());
            }
            recordPayment(invoice, payment.command(), payment.amount());
        }

        Facture saved = persist(invoice, batch.actorId());
        for (PaymentToApply payment : validated) {
            if (hasKey(payment.command().idempotencyKey())) {
                idempotency.complete(payment.command().idempotencyKey(), saved);
            }
        }
        afterPayment(saved, batch.actorId(), batchAmount);
        return saved;
    }

    private void recordPayment(Facture invoice, PayInvoiceCommand command, BigDecimal amount) {
        boolean firstPayment = policy.isFirstPayment(invoice);
        support.refreshNature(invoice);
        invoice.enregistrerPaiement(command.actorId(), command.mode(), amount,
                command.reference(), command.dueDate());
        ledger.recordPayment(command.invoiceId(), amount, command.mode(), invoice.getStatut(),
                command.reference(), LocalDateTime.now());
        if (policy.shouldApplyFirstSaleStock(invoice, firstPayment)) {
            support.applyFirstSaleStock(invoice, command.actorId());
        }
    }

    private Facture persist(Facture invoice, String actorId) {
        signatures.refresh(invoice, actorId, "FACTURE_WORKFLOW");
        return invoices.save(invoice);
    }

    private void afterPayment(Facture invoice, String actorId, BigDecimal amount) {
        BigDecimal remaining = support.normalizeAmount(invoice.getResteAPayer());
        if (ch.sghaier.mystocky.services.facture.TypeFacture.VENTE.equals(invoice.getType())) {
            support.recordSalePayment(actorId, amount);
        }
        support.notifyPayment(invoice, actorId, amount, remaining);
    }

    private boolean hasKey(String key) {
        return key != null && !key.isBlank();
    }

    private record PaymentToApply(PayInvoiceCommand command, BigDecimal amount) {}
}
