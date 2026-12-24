package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.DiscountRules;

public interface DiscountPhaseWriter {
    DiscountRules getRules();
    void setRules(DiscountRules rules);
}
