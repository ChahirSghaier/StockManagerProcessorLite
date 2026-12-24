package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.entities.config.SystemConfigKey;
import ch.sghaier.mystocky.services.SystemConfigService;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ExecutionPlanBuilder {

    private final SystemConfigService systemConfigService;

    public ExecutionPlan build(IntentDecision incoming, ConflictSet conflicts,
                                List<IntentDecision> activePool) {
        if ("SYSTEM_INIT".equals(incoming.kind())) {
            if (!incoming.causalParents().isEmpty()) {
                log.warn("SYSTEM_INIT must have no causal parents, got {}", incoming.causalParents());
                return ExecutionPlan.reject(incoming, "SYSTEM_INIT must have no causal parents");
            }
            if (systemConfigService.getBoolean(SystemConfigKey.SYSTEM_IMMUTABLE_BOUND, false)) {
                log.warn("SYSTEM_INIT rejected — system already bootstrapped");
                return ExecutionPlan.reject(incoming, "SYSTEM_ALREADY_BOOTSTRAPPED");
            }
        }

        if (!conflicts.hasConflicts()) {
            log.debug("No conflicts for intent={} kind={}", incoming.intentId(), incoming.kind());
            return ExecutionPlan.accept(incoming);
        }

        boolean blockedByP0 = incoming.priorityClass().ordinal() > PriorityClass.P0_HARD_COMMIT.ordinal()
                && conflicts.conflicts().stream()
                        .anyMatch(c -> c.type() == ConflictType.PRIORITY_CONFLICT
                                && isP0AlreadyApplied(c, activePool));

        if (blockedByP0) {
            log.warn("P0 hard commit blocks incoming intent={} kind={}", incoming.intentId(), incoming.kind());
            return ExecutionPlan.reject(incoming, "Blocked by existing P0 hard commit");
        }

        boolean incomingIsHardCommit = incoming.priorityClass() == PriorityClass.P0_HARD_COMMIT;
        boolean outranked = activePool.stream()
                .anyMatch(a -> a.resourceKey().equals(incoming.resourceKey())
                        && incoming.priorityClass().ordinal() > a.priorityClass().ordinal()
                        && !incoming.intentId().equals(a.intentId()));

        if (outranked) {
            log.info("Deferring intent={} kind={} — outranked by active higher-priority intent",
                    incoming.intentId(), incoming.kind());
            return ExecutionPlan.defer(incoming);
        }

        if (incomingIsHardCommit) {
            List<IntentDecision> compensations = activePool.stream()
                    .filter(a -> a.resourceKey().equals(incoming.resourceKey())
                            && a.priorityClass().ordinal() > incoming.priorityClass().ordinal())
                    .toList();
            if (!compensations.isEmpty()) {
                return new ExecutionPlan(List.of(incoming), List.of(), List.of(), compensations);
            }
        }

        return ExecutionPlan.accept(incoming);
    }

    private boolean isP0AlreadyApplied(ConflictSet.Conflict conflict, List<IntentDecision> activePool) {
        return activePool.stream()
                .anyMatch(a -> a.intentId().equals(conflict.withIntentId())
                        && a.priorityClass() == PriorityClass.P0_HARD_COMMIT);
    }
}
