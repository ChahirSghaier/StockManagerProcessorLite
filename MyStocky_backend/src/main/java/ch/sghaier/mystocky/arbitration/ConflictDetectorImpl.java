package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.services.IntentGraphService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ConflictDetectorImpl implements ConflictDetector {

    private static final long DEFAULT_SLACK_WINDOW_MS = 500;

    private final IntentGraphService graphService;

    @Override
    public ConflictSet detect(IntentDecision incoming, List<IntentDecision> activePool, CausalGraph graph) {
        List<ConflictSet.Conflict> conflicts = new ArrayList<>();

        for (IntentDecision active : activePool) {
            if (!incoming.resourceKey().equals(active.resourceKey())) continue;
            if (incoming.intentId().equals(active.intentId())) continue;

            if (isIdentityConflict(incoming, active)) {
                conflicts.add(new ConflictSet.Conflict(ConflictType.IDENTITY_CONFLICT,
                        active.intentId(), active.resourceKey(),
                        "Duplicate intent: " + incoming.correlationId()));
                continue;
            }

            if (isTemporalConflict(incoming, active)) {
                conflicts.add(new ConflictSet.Conflict(ConflictType.TEMPORAL_CONFLICT,
                        active.intentId(), active.resourceKey(),
                        "Temporal overlap within slack window"));
            }

            if (isCausalConflict(incoming, active, graph)) {
                conflicts.add(new ConflictSet.Conflict(ConflictType.CAUSAL_CONFLICT,
                        active.intentId(), active.resourceKey(),
                        "Causally independent intents for same resource"));
            }

            if (isPriorityConflict(incoming, active)) {
                conflicts.add(new ConflictSet.Conflict(ConflictType.PRIORITY_CONFLICT,
                        active.intentId(), active.resourceKey(),
                        resolvePriorityLabel(incoming.priorityClass(), active.priorityClass())));
            }
        }

        return new ConflictSet(conflicts);
    }

    boolean isTemporalConflict(IntentDecision a, IntentDecision b) {
        return Math.abs(java.time.Duration.between(a.timestamp(), b.timestamp()).toMillis())
                <= DEFAULT_SLACK_WINDOW_MS;
    }

    boolean isCausalConflict(IntentDecision incoming, IntentDecision active, CausalGraph graph) {
        if (graph == null) return false;
        boolean incomingReachableFromActive = graph.nodes().stream()
                .anyMatch(n -> n.id().equals(incoming.intentId()));
        boolean activeReachableFromIncoming = graph.nodes().stream()
                .anyMatch(n -> n.id().equals(active.intentId()));
        return !incomingReachableFromActive && !activeReachableFromIncoming;
    }

    boolean isPriorityConflict(IntentDecision incoming, IntentDecision active) {
        return incoming.priorityClass().ordinal() != active.priorityClass().ordinal();
    }

    boolean isIdentityConflict(IntentDecision incoming, IntentDecision active) {
        return incoming.correlationId() != null
                && incoming.correlationId().equals(active.correlationId());
    }

    private String resolvePriorityLabel(PriorityClass incoming, PriorityClass active) {
        return incoming.ordinal() < active.ordinal()
                ? "Incoming " + incoming + " outranks active " + active
                : "Incoming " + incoming + " outranked by active " + active;
    }
}
