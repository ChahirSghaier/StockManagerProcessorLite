package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.SystemConfigJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface JpaSystemConfigRepository extends JpaRepository<SystemConfigJpa, String> {

    Optional<SystemConfigJpa> findByConfigKey(String configKey);
}
