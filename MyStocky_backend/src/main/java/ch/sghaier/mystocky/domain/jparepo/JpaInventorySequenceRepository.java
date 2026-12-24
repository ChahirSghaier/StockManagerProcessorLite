package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InventorySequenceJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaInventorySequenceRepository extends JpaRepository<InventorySequenceJpa, String> {
}
