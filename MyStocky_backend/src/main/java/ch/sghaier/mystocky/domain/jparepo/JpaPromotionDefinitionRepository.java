package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PromotionDefinitionJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface JpaPromotionDefinitionRepository extends JpaRepository<PromotionDefinitionJpa, Long> {

    @Query("SELECT p FROM PromotionDefinitionJpa p WHERE p.active = true AND (p.startDate IS NULL OR p.startDate <= :now) AND (p.endDate IS NULL OR p.endDate >= :now)")
    List<PromotionDefinitionJpa> findActiveAndValid(@Param("now") LocalDateTime now);
}
