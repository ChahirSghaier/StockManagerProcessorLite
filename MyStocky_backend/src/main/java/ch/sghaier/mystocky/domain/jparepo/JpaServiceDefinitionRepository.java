package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaServiceDefinitionRepository extends JpaRepository<ServiceDefinitionJpa, String> {

    List<ServiceDefinitionJpa> findAllByOrderBySortOrder();

    Page<ServiceDefinitionJpa> findAllByOrderBySortOrder(Pageable pageable);

    List<ServiceDefinitionJpa> findByActiveTrueOrderBySortOrder();

    Page<ServiceDefinitionJpa> findByActiveTrueOrderBySortOrder(Pageable pageable);

    Optional<ServiceDefinitionJpa> findByCode(String code);
}
