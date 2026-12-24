package ch.sghaier.mystocky.repositories;

import ch.sghaier.mystocky.domain.entity.InvoiceFinancialCorrectionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceFinancialCorrectionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public class JpaInvoiceFinancialCorrectionAdapter implements InvoiceFinancialCorrectionPort {
    private final JpaInvoiceFinancialCorrectionRepository corrections;
    private final JpaInvoiceRepository invoices;

    public JpaInvoiceFinancialCorrectionAdapter(
            JpaInvoiceFinancialCorrectionRepository corrections,
            JpaInvoiceRepository invoices
    ) {
        this.corrections = corrections;
        this.invoices = invoices;
    }

    @Override
    @Transactional(readOnly = true)
    public List<InvoiceFinancialCorrection> findByInvoiceId(String invoiceId) {
        return corrections.findByInvoice_IdOrderByCreatedAtAscIdAsc(invoiceId).stream()
                .map(JpaInvoiceFinancialCorrectionAdapter::toDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<InvoiceFinancialCorrection> findLatestByInvoiceId(String invoiceId) {
        return corrections.findFirstByInvoice_IdOrderByCreatedAtDescIdDesc(invoiceId)
                .map(JpaInvoiceFinancialCorrectionAdapter::toDomain);
    }

    @Override
    public InvoiceFinancialCorrection save(InvoiceFinancialCorrection correction) {
        InvoiceFinancialCorrectionJpa jpa = new InvoiceFinancialCorrectionJpa();
        jpa.setId(correction.id());
        jpa.setInvoice(invoices.getReferenceById(correction.invoiceId()));
        jpa.setAmountBefore(correction.amountBefore().toPlainString());
        jpa.setAmountAfter(correction.amountAfter().toPlainString());
        jpa.setPaidAmountAtCorrection(correction.paidAmountAtCorrection().toPlainString());
        jpa.setBalanceBefore(correction.balanceBefore().toPlainString());
        jpa.setBalanceAfter(correction.balanceAfter().toPlainString());
        jpa.setActorId(correction.actorId());
        jpa.setReason(correction.reason());
        jpa.setCreatedAt(correction.createdAt());
        corrections.save(jpa);
        return correction;
    }

    private static InvoiceFinancialCorrection toDomain(InvoiceFinancialCorrectionJpa jpa) {
        return new InvoiceFinancialCorrection(
                jpa.getId(),
                jpa.getInvoice().getId(),
                new BigDecimal(jpa.getAmountBefore()),
                new BigDecimal(jpa.getAmountAfter()),
                new BigDecimal(jpa.getPaidAmountAtCorrection()),
                new BigDecimal(jpa.getBalanceBefore()),
                new BigDecimal(jpa.getBalanceAfter()),
                jpa.getActorId(),
                jpa.getReason(),
                jpa.getCreatedAt()
        );
    }
}
