package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaInvoiceReturnRepository extends JpaRepository<InvoiceReturnJpa, Long> {

    void deleteByInvoice_Id(String invoiceId);

    List<InvoiceReturnJpa> findByInvoice_Id(String invoiceId);

    Optional<InvoiceReturnJpa> findByInvoice_IdAndReturnId(String invoiceId, String returnId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM InvoiceReturnJpa r WHERE r.returnId = :returnId")
    Optional<InvoiceReturnJpa> findByReturnIdForUpdate(@Param("returnId") String returnId);

    Optional<InvoiceReturnJpa> findByReturnId(String returnId);

    List<InvoiceReturnJpa> findByInvoice_IdIn(List<String> invoiceIds);

    @EntityGraph(attributePaths = "invoice")
    List<InvoiceReturnJpa> findByUserIdAndDateRetourBetween(String userId, LocalDateTime start, LocalDateTime end);

    @Query("SELECT r FROM InvoiceReturnJpa r JOIN FETCH r.invoice i WHERE i.sessionId = :sessionId ORDER BY r.dateRetour DESC")
    List<InvoiceReturnJpa> findByInvoiceSessionId(@Param("sessionId") String sessionId);
}
