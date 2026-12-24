package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaAgentDailySessionRepository extends JpaRepository<AgentDailySessionJpa, String>, JpaSpecificationExecutor<AgentDailySessionJpa> {

    Optional<AgentDailySessionJpa> findByAgentIdAndSessionDate(String agentId, LocalDate sessionDate);

    Optional<AgentDailySessionJpa> findFirstByAgentIdAndStatusOrderByOpenedAtDesc(String agentId, SessionStatus status);

    Optional<AgentDailySessionJpa> findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
            String agentId, LocalDate sessionDate, SessionStatus status);

    Optional<AgentDailySessionJpa> findFirstByAgentIdOrderByOpenedAtDesc(String agentId);

    List<AgentDailySessionJpa> findByAgentIdOrderBySessionDateDesc(String agentId);

    Page<AgentDailySessionJpa> findByAgentId(String agentId, Pageable pageable);

    Page<AgentDailySessionJpa> findByStatus(SessionStatus status, Pageable pageable);

    Page<AgentDailySessionJpa> findAllByOrderByOpenedAtDesc(Pageable pageable);

    boolean existsByAgentIdAndSessionDateAndStatus(String agentId, LocalDate sessionDate, SessionStatus status);

    List<AgentDailySessionJpa> findBySessionDate(LocalDate sessionDate);

    List<AgentDailySessionJpa> findBySessionDateAndStatus(LocalDate sessionDate, SessionStatus status);
}
