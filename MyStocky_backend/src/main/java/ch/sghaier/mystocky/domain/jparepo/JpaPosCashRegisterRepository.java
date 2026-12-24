package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;

public interface JpaPosCashRegisterRepository
        extends JpaRepository<PosCashRegisterJpa, String>,
                JpaSpecificationExecutor<PosCashRegisterJpa> {

    Optional<PosCashRegisterJpa> findByCode(String code);
}
