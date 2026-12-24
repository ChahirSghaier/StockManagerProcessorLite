package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.UnitConversionRuleJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaUnitConversionRuleRepository extends JpaRepository<UnitConversionRuleJpa, Long> {
}
