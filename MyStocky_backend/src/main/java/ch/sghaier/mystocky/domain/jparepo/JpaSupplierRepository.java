package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.procurement.persistence.SupplierJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface JpaSupplierRepository extends JpaRepository<SupplierJpa, String> {
    Optional<SupplierJpa> findByCode(String code);
}
