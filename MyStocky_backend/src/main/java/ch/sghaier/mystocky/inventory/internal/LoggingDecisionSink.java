package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "inventory.write.enforcement.sink", havingValue = "LOGGING", matchIfMissing = true)
@Slf4j
public class LoggingDecisionSink implements DecisionSink {

    @Override
    public void handle(PolicyDecision decision, WriteTrace trace) {
        switch (decision.action()) {
            case BLOCK -> log.warn("[WRITE_POLICY] [BLOCK] action={} category={} state={} reason={} trace={}",
                decision.action(), decision.category(), decision.state(), decision.reason(), trace);

            case WARN -> log.warn("[WRITE_POLICY] [WARN] action={} category={} state={} reason={} trace={}",
                decision.action(), decision.category(), decision.state(), decision.reason(), trace);

            case DOWNGRADE_ONLY -> log.warn("[WRITE_POLICY] [DOWNGRADE] action={} category={} state={} reason={}",
                decision.action(), decision.category(), decision.state(), decision.reason());

            default -> log.debug("[WRITE_POLICY] [ALLOW] action={} category={} state={} trace={}",
                decision.action(), decision.category(), decision.state(), trace);
        }
    }
}
