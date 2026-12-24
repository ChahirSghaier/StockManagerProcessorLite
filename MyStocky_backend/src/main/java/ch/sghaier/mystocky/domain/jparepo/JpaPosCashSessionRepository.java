package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;

public interface JpaPosCashSessionRepository
        extends JpaRepository<PosCashSessionJpa, String>,
                JpaSpecificationExecutor<PosCashSessionJpa> {

    Optional<PosCashSessionJpa> findByAgentIdAndSessionId(String agentId, String sessionId);

    Optional<PosCashSessionJpa> findFirstByAgentIdAndStatusOrderByOpenedAtDesc(String agentId, String status);

    List<PosCashSessionJpa> findByAgentIdAndStatusOrderByOpenedAtDesc(String agentId, String status);

    Optional<PosCashSessionJpa> findBySessionId(String sessionId);

    Optional<PosCashSessionJpa> findFirstByCashRegisterIdAndStatusOrderByOpenedAtDesc(String cashRegisterId, String status);

    List<PosCashSessionJpa> findByStatus(String status);
}
