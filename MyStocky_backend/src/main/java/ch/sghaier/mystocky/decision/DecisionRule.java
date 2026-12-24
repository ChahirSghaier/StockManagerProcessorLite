package ch.sghaier.mystocky.decision;

import java.util.List;

public interface DecisionRule {
    int getPriority();
    boolean supports(String entityType);
    List<DecisionSignal> evaluate(GraphContext context);
}
