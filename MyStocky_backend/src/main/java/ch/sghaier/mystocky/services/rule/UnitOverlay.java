package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;

public interface UnitOverlay extends Overlay<EffectiveUnitRules> {
    @Override
    default int order() { return 1; }
}
