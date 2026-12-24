package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaCausalEdgeRepository extends JpaRepository<CausalEdgeJpa, String> {

    List<CausalEdgeJpa> findByFromMovementId(String fromMovementId);

    List<CausalEdgeJpa> findByToMovementId(String toMovementId);

    List<CausalEdgeJpa> findByRelationshipType(String relationshipType);

    List<CausalEdgeJpa> findByFromMovementIdOrToMovementId(String fromMovementId, String toMovementId);
}
