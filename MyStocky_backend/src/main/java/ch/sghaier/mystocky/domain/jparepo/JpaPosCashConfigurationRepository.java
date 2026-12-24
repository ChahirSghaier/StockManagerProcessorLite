package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PosCashConfigurationJpa;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaPosCashConfigurationRepository extends JpaRepository<PosCashConfigurationJpa, String> {
}
