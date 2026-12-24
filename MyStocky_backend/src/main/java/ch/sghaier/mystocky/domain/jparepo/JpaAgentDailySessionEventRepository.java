package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaAgentDailySessionEventRepository extends JpaRepository<AgentDailySessionEventJpa, String> {

    List<AgentDailySessionEventJpa> findBySessionIdOrderByTimestampDesc(String sessionId);

    Page<AgentDailySessionEventJpa> findBySessionIdOrderByTimestampDesc(String sessionId, Pageable pageable);

    long countBySessionId(String sessionId);
}
