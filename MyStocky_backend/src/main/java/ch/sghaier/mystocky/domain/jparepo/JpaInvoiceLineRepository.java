package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface JpaInvoiceLineRepository extends JpaRepository<InvoiceLineJpa, Long> {

    void deleteByInvoice_Id(String invoiceId);

    List<InvoiceLineJpa> findByInvoice_Id(String invoiceId);

    List<InvoiceLineJpa> findByInvoice_IdIn(List<String> invoiceIds);

    @Query("SELECT COALESCE(SUM(l.sousTotal), 0) FROM InvoiceLineJpa l WHERE l.serviceCode IS NOT NULL AND l.invoice.id IN (SELECT i.id FROM InvoiceJpa i WHERE i.dateEmission BETWEEN :start AND :end)")
    Double aggregateServiceRevenue(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT l.serviceCode, COALESCE(SUM(l.sousTotal), 0), COUNT(l) FROM InvoiceLineJpa l WHERE l.serviceCode IS NOT NULL GROUP BY l.serviceCode")
    List<Object[]> aggregateServiceRevenue();

    @Query("SELECT l.serviceCode, i.dateEmission, COALESCE(SUM(l.sousTotal), 0), COUNT(l) FROM InvoiceLineJpa l JOIN InvoiceJpa i ON i.id = l.invoice.id WHERE l.serviceCode IS NOT NULL AND i.dateEmission BETWEEN :start AND :end GROUP BY l.serviceCode, i.dateEmission")
    List<Object[]> aggregateServiceRevenueByDate(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT l.unite, COALESCE(SUM(l.quantite), 0) FROM InvoiceLineJpa l WHERE l.productId = :productId AND l.invoice.id IN (SELECT i.id FROM InvoiceJpa i WHERE i.statut NOT IN ('ANNULEE', 'BROUILLON')) GROUP BY l.unite")
    List<Object[]> aggregateReservedByProductId(@Param("productId") String productId);
}
