package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.PricingRules;

public interface PricingPhaseWriter {
    PricingRules getRules();
    void setRules(PricingRules rules);
}
