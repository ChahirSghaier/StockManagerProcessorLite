package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.SetupStateJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaSetupStateRepository extends JpaRepository<SetupStateJpa, String> {
}
