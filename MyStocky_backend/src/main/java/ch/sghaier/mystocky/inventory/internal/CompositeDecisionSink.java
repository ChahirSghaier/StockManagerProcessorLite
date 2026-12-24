package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@ConditionalOnProperty(name = "inventory.write.enforcement.sink", havingValue = "COMPOSITE")
public class CompositeDecisionSink implements DecisionSink {

    private final List<DecisionSink> sinks;

    public CompositeDecisionSink(List<DecisionSink> sinks) {
        this.sinks = sinks;
    }

    @Override
    public void handle(PolicyDecision decision, WriteTrace trace) {
        for (DecisionSink sink : sinks) {
            sink.handle(decision, trace);
        }
    }
}
