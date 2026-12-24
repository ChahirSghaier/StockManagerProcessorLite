package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoiceFinancialCorrectionJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface JpaInvoiceFinancialCorrectionRepository extends JpaRepository<InvoiceFinancialCorrectionJpa, String> {
    List<InvoiceFinancialCorrectionJpa> findByInvoice_IdOrderByCreatedAtAscIdAsc(String invoiceId);

    Optional<InvoiceFinancialCorrectionJpa> findFirstByInvoice_IdOrderByCreatedAtDescIdDesc(String invoiceId);
}
