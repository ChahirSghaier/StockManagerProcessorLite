package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.dto.causal.CausalGraph;
import java.util.List;

public interface ConflictDetector {

    ConflictSet detect(IntentDecision incoming, List<IntentDecision> activePool, CausalGraph graph);
}
