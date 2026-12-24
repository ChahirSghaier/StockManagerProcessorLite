package ch.sghaier.mystocky.returns.persistence;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaReturnOrderLineRepository extends JpaRepository<ReturnOrderLineJpa, String> {
    @EntityGraph(attributePaths = "returnOrder")
    List<ReturnOrderLineJpa> findBySourceInvoiceReturnId(String sourceInvoiceReturnId);
}
