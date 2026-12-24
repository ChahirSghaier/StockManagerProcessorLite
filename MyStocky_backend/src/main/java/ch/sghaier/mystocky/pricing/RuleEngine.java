package ch.sghaier.mystocky.pricing;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RuleEngine {

    private final List<PricingRule> rules;

    public void evaluate(PricingLine line, PricingContext context, PricingDecision decision) {
        List<PricingRule> sorted = rules.stream()
                .sorted(Comparator.comparingInt(PricingRule::priority))
                .toList();

        for (PricingRule rule : sorted) {
            if (rule.condition(line, context)) {
                PricingEffect effect = rule.effect(line, context, decision);
                effect.applyTo(decision);
                Map<String, Object> traceEntry = effect.toTraceEntry();
                decision.getStageTrace().put(rule.ruleId(), traceEntry);
            }
        }
    }
}
