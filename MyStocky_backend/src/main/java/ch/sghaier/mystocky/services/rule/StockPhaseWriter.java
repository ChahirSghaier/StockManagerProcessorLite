package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.StockRules;

public interface StockPhaseWriter {
    StockRules getRules();
    void setRules(StockRules rules);
}
