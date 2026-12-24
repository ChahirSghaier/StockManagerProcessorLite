package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.procurement.persistence.PurchaseOrderJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface JpaPurchaseOrderRepository extends JpaRepository<PurchaseOrderJpa, String> {
    List<PurchaseOrderJpa> findByStatus(String status);
}
