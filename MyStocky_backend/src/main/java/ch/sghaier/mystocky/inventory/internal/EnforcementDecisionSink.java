package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "inventory.write.enforcement.sink", havingValue = "ENFORCEMENT")
@RequiredArgsConstructor
@Slf4j
public class EnforcementDecisionSink implements DecisionSink {

    private final EnforcementActivationConfig activationConfig;

    @Override
    public void handle(PolicyDecision decision, WriteTrace trace) {
        if (decision.action() == PolicyAction.BLOCK) {
            if (!activationConfig.isEnforcementActive(decision)) {
                log.warn("[WRITE_POLICY] [ENFORCEMENT_BLOCKED] suppressed by activation config: action={} category={} reason={}",
                    decision.action(), decision.category(), decision.reason());
                return;
            }

            activationConfig.recordBlockIncident();
            log.error("[WRITE_POLICY] [ENFORCEMENT] Blocking write: action={} category={} reason={} trace={}",
                decision.action(), decision.category(), decision.reason(), trace);
            throw new InventoryWriteBlockedException(
                "Write blocked by policy engine: " + decision.reason());
        }
    }
}
