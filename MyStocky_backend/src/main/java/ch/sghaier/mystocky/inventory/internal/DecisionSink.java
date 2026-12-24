package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;

public interface DecisionSink {
    void handle(PolicyDecision decision, WriteTrace trace);
}
