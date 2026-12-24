package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.MutationCoverageIndex.CoverageReport;
import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineSnapshot;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class WritePolicyEngine {

    private final WritePolicyStateMachine stateMachine;

    public PolicyDecision decide(WritePathCategory category, WriteContext context) {
        return stateMachine.decide(category, context);
    }

    public PolicyDecision decide(WritePathCategory category, WriteContext context,
                                  CoverageReport coverage, RollingStats stats,
                                  BaselineSnapshot baseline) {
        return stateMachine.decide(category, context);
    }

    public StateMachineState resolveTier() {
        return stateMachine.getCurrentState();
    }

    public boolean isShadow() { return stateMachine.getCurrentState() == StateMachineState.SHADOW; }
    public boolean isGated() { return stateMachine.getCurrentState() == StateMachineState.GATED; }
    public boolean isEnforced() { return stateMachine.getCurrentState() == StateMachineState.ENFORCED; }

    public WritePolicyStateMachine getStateMachine() { return stateMachine; }
}
