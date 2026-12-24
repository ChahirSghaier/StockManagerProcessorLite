package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaAgentDailyFinancialFactRepository extends JpaRepository<AgentDailyFinancialFactJpa, Long> {

    void deleteByFactDate(LocalDate factDate);

    List<AgentDailyFinancialFactJpa> findByFactDateBetween(LocalDate start, LocalDate end);

    Optional<AgentDailyFinancialFactJpa> findByFactDateAndAgentId(LocalDate factDate, String agentId);

    List<AgentDailyFinancialFactJpa> findByAgentId(String agentId);

    List<AgentDailyFinancialFactJpa> findByFactDate(LocalDate factDate);

    @Query("SELECT a.agentId AS agentId, a.agentName AS agentName, SUM(a.revenueTtc) AS revenueTtc, SUM(a.revenueHt) AS revenueHt, SUM(a.grossProfitHt) AS grossProfitHt, SUM(a.invoiceCount) AS invoiceCount FROM AgentDailyFinancialFactJpa a WHERE a.factDate >= :from GROUP BY a.agentId, a.agentName")
    List<Object[]> aggregateAgentPerformance(@Param("from") LocalDate from);
}
