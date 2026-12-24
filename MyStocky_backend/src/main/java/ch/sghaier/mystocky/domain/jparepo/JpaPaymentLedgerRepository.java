package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PaymentLedgerJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface JpaPaymentLedgerRepository extends JpaRepository<PaymentLedgerJpa, Long> {
    List<PaymentLedgerJpa> findByInvoice_IdOrderByCreatedAtAsc(String invoiceId);

    List<PaymentLedgerJpa> findByInvoice_IdAndOperationTypeOrderByCreatedAtAsc(String invoiceId,
                                                                                String operationType);

    List<PaymentLedgerJpa> findByInvoice_IdInOrderByCreatedAtAsc(List<String> invoiceIds);
}
