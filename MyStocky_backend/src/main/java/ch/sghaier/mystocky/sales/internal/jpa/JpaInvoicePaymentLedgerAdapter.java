package ch.sghaier.mystocky.sales.internal.jpa;

import ch.sghaier.mystocky.domain.entity.PaymentLedgerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.sales.api.InvoicePaymentLedgerPort;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.stereotype.Repository;

@Repository
public class JpaInvoicePaymentLedgerAdapter implements InvoicePaymentLedgerPort {
    private final JpaInvoiceRepository invoices;
    private final JpaPaymentLedgerRepository ledger;

    public JpaInvoicePaymentLedgerAdapter(JpaInvoiceRepository invoices, JpaPaymentLedgerRepository ledger) {
        this.invoices = invoices;
        this.ledger = ledger;
    }

    @Override
    public void recordPayment(String invoiceId, BigDecimal amount, ModePaiement mode, FactureStatus status,
                              String reference, LocalDateTime createdAt) {
        PaymentLedgerJpa entry = new PaymentLedgerJpa();
        entry.setInvoice(invoices.getReferenceById(invoiceId));
        entry.setAmount(amount);
        entry.setAmountExact(amount.toPlainString());
        entry.setMethod(mode.name());
        entry.setStatus(status.name());
        entry.setExternalRef(reference);
        entry.setCreatedAt(createdAt);
        ledger.save(entry);
    }

    @Override
    public List<RemboursementFacture> findRefunds(String invoiceId) {
        return ledger.findByInvoice_IdAndOperationTypeOrderByCreatedAtAsc(invoiceId, "REFUND").stream()
                .map(entry -> RemboursementFacture.builder()
                        .modePaiement(ModePaiement.valueOf(entry.getMethod()))
                        .montant(entry.resolvedAmount().negate())
                        .dateRemboursement(entry.getCreatedAt())
                        .reference(entry.getExternalRef())
                        .build())
                .collect(Collectors.toList());
    }

    @Override
    public void recordRefund(String invoiceId, BigDecimal amount, ModePaiement mode, String reference,
                             LocalDateTime createdAt) {
        PaymentLedgerJpa entry = new PaymentLedgerJpa();
        entry.setInvoice(invoices.getReferenceById(invoiceId));
        entry.setAmount(amount.negate());
        entry.setAmountExact(amount.negate().toPlainString());
        entry.setMethod(mode.name());
        entry.setStatus(FactureStatus.ANNULEE.name());
        entry.setOperationType("REFUND");
        entry.setExternalRef(reference);
        entry.setCreatedAt(createdAt);
        ledger.save(entry);
    }
}
