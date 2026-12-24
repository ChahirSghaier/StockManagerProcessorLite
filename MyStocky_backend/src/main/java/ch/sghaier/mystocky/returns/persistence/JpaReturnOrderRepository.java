package ch.sghaier.mystocky.returns.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface JpaReturnOrderRepository extends JpaRepository<ReturnOrderJpa, String>,
        JpaSpecificationExecutor<ReturnOrderJpa> {
}
