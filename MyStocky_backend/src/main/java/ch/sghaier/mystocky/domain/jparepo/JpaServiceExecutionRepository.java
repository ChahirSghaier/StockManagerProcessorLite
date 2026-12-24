package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface JpaServiceExecutionRepository extends JpaRepository<ServiceExecutionJpa, String>,
        JpaSpecificationExecutor<ServiceExecutionJpa> {

    List<ServiceExecutionJpa> findByInvoiceIdOrderByLineIndex(String invoiceId);

    long countByServiceCodeAndStatus(String serviceCode, String status);
}
