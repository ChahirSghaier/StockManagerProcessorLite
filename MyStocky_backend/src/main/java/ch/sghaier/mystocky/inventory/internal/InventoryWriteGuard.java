package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph.WriteTrace;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class InventoryWriteGuard {

    private final StockMutationAuditor auditor;
    private final StockMutationTraceGraph traceGraph;
    private final InventoryMutationClassifier classifier;
    private final WritePolicyEngine policyEngine;
    private final List<DecisionSink> decisionSinks;

    public void recordWrite(String productId, String locationCode, String operation, String originType) {
        WritePathCategory category = classifier.classifyFromCallStack();
        record(productId, locationCode, operation, originType, category, WriteContext.UNKNOWN);
    }

    public void recordWrite(String productId, String locationCode, String operation,
                            String originType, WriteContext context) {
        WritePathCategory category = classifier.classifyFromCallStack();
        record(productId, locationCode, operation, originType, category, context);
    }

    public void recordWrite(String productId, String locationCode, String operation,
                            String originType, WritePathCategory category) {
        record(productId, locationCode, operation, originType, category, WriteContext.UNKNOWN);
    }

    public void recordWrite(String productId, String locationCode, String operation,
                            String originType, WritePathCategory category, WriteContext context) {
        record(productId, locationCode, operation, originType, category, context);
    }

    public void recordMissing(String productId, String locationCode, String operation, String originType) {
        WritePathCategory category = classifier.classifyFromCallStack();
        log.warn("[WRITE_GUARD] [{}] MISSING productId={} location={} operation={} origin={}",
            category, productId, locationCode, operation, originType);
        auditor.recordMovementMissing(productId, operation, originType);
        traceGraph.record(productId, locationCode, operation + "_FAILED", originType, category, WriteContext.UNKNOWN);
    }

    private void record(String productId, String locationCode, String operation,
                        String originType, WritePathCategory category, WriteContext context) {
        PolicyDecision decision = policyEngine.decide(category, context);
        WriteTrace trace = traceGraph.record(productId, locationCode, operation, originType, category, context);
        for (DecisionSink sink : decisionSinks) {
            sink.handle(decision, trace);
        }
        auditor.recordMovementProduced(productId, operation, originType);
    }

    public long getProducedCount() { return auditor.getMovementProducedCount(); }
    public long getMissingCount() { return auditor.getMovementMissingCount(); }
    public long getTraceCount() { return traceGraph.getTraceCount(); }
    public StockMutationTraceGraph getTraceGraph() { return traceGraph; }
    public InventoryMutationClassifier getClassifier() { return classifier; }
    public WritePolicyEngine getPolicyEngine() { return policyEngine; }


}
