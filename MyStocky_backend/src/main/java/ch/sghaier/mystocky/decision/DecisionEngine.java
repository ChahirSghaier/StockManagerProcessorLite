package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.explain.CrossDomainExplainResponse;
import java.util.List;

public interface DecisionEngine {
    DecisionResponse evaluate(CrossDomainExplainResponse crossDomainResponse);
    List<String> getActiveRules();
}
