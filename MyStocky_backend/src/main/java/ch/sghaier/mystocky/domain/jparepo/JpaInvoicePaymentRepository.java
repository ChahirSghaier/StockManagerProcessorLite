package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface JpaInvoicePaymentRepository extends JpaRepository<InvoicePaymentJpa, Long> {

    void deleteByInvoice_Id(String invoiceId);

    List<InvoicePaymentJpa> findByInvoice_Id(String invoiceId);

    List<InvoicePaymentJpa> findByInvoice_IdIn(List<String> invoiceIds);

    @EntityGraph(attributePaths = "invoice")
    List<InvoicePaymentJpa> findByUserIdAndDatePaiementBetween(String userId, LocalDateTime start, LocalDateTime end);

    @Query("SELECT p FROM InvoicePaymentJpa p JOIN FETCH p.invoice i WHERE i.sessionId = :sessionId ORDER BY p.datePaiement DESC")
    List<InvoicePaymentJpa> findByInvoiceSessionId(@Param("sessionId") String sessionId);
}
