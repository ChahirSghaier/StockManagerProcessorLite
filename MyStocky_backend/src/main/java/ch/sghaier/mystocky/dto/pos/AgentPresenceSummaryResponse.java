package ch.sghaier.mystocky.dto.pos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Résumé de présence des agents pour le Dashboard Admin.
 * Fournit les KPI temps réel : présents, absents, suspendus,
 * sessions ouvertes et sessions auto-fermées.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AgentPresenceSummaryResponse {

    /** Nombre d'agents avec presenceStatus = PRESENT */
    private long agentsPresent;

    /** Nombre d'agents avec presenceStatus = ABSENT */
    private long agentsAbsent;

    /** Nombre d'agents avec presenceStatus = SUSPENDED ou DISABLED */
    private long agentsSuspended;

    /** Nombre de sessions actuellement OPEN */
    private long sessionsOpened;

    /** Nombre de sessions auto-fermées (autoClosed = true) */
    private long sessionsAutoClosed;

    /** Total d'agents actifs dans le système */
    private long totalAgents;
}
