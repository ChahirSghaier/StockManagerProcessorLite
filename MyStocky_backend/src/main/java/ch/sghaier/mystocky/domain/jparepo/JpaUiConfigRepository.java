package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaUiConfigRepository extends JpaRepository<UiConfigJpa, String> {
}
