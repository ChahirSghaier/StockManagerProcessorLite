package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;

public interface UnitPhaseWriter {
    EffectiveUnitRules getRules();
    void setRules(EffectiveUnitRules rules);
}
