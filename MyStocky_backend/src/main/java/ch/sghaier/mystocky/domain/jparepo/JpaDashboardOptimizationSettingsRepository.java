package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaDashboardOptimizationSettingsRepository extends JpaRepository<DashboardOptimizationSettingsJpa, String> {
}
