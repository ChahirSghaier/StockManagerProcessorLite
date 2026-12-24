package ch.sghaier.mystocky.inventory.internal;

public record PolicyDecision(
    PolicyAction action,
    WritePathCategory category,
    StateMachineState state,
    SafetyGate.GateResult gateResult,
    String reason,
    long timestamp
) {
    public static PolicyDecision allow(WritePathCategory category, StateMachineState state) {
        return new PolicyDecision(PolicyAction.ALLOW, category, state, null, "normal", System.currentTimeMillis());
    }

    public static PolicyDecision warn(WritePathCategory category, StateMachineState state, String reason) {
        return new PolicyDecision(PolicyAction.WARN, category, state, null, reason, System.currentTimeMillis());
    }

    public static PolicyDecision block(WritePathCategory category, StateMachineState state, String reason) {
        return new PolicyDecision(PolicyAction.BLOCK, category, state, null, reason, System.currentTimeMillis());
    }
}
