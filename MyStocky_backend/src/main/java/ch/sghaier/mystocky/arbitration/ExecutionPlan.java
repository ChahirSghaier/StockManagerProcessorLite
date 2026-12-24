package ch.sghaier.mystocky.arbitration;

import java.util.List;

public record ExecutionPlan(
        List<IntentDecision> accepted,
        List<IntentDecision> rejected,
        List<IntentDecision> deferred,
        List<IntentDecision> compensations
) {
    public boolean canProceed() { return !accepted.isEmpty(); }

    public static ExecutionPlan accept(IntentDecision decision) {
        return new ExecutionPlan(List.of(decision), List.of(), List.of(), List.of());
    }

    public static ExecutionPlan reject(IntentDecision decision, String reason) {
        return new ExecutionPlan(List.of(), List.of(decision), List.of(), List.of());
    }

    public static ExecutionPlan defer(IntentDecision decision) {
        return new ExecutionPlan(List.of(), List.of(), List.of(decision), List.of());
    }

    public static ExecutionPlan compensate(IntentDecision original, IntentDecision compensation) {
        return new ExecutionPlan(List.of(), List.of(original), List.of(), List.of(compensation));
    }
}
