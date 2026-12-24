package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PricingAuditLogJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface JpaPricingAuditLogRepository extends JpaRepository<PricingAuditLogJpa, String> {

    List<PricingAuditLogJpa> findByDivergentTrue();

    List<PricingAuditLogJpa> findByInvoiceIdOrderByComputedAt(String invoiceId);
}
