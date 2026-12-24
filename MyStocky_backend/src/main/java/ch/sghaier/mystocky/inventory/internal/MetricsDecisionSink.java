package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import org.springframework.stereotype.Component;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class MetricsDecisionSink implements DecisionSink {

    private final ConcurrentHashMap<PolicyAction, AtomicLong> counters = new ConcurrentHashMap<>();

    @Override
    public void handle(PolicyDecision decision, WriteTrace trace) {
        counters.computeIfAbsent(decision.action(), k -> new AtomicLong()).incrementAndGet();
    }

    public Map<PolicyAction, Long> getCounts() {
        return Map.of(
            PolicyAction.ALLOW, counters.getOrDefault(PolicyAction.ALLOW, new AtomicLong(0)).get(),
            PolicyAction.WARN, counters.getOrDefault(PolicyAction.WARN, new AtomicLong(0)).get(),
            PolicyAction.BLOCK, counters.getOrDefault(PolicyAction.BLOCK, new AtomicLong(0)).get()
        );
    }

    public long getCount(PolicyAction action) {
        return counters.getOrDefault(action, new AtomicLong(0)).get();
    }
}
