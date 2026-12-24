package ch.sghaier.mystocky.dto.rule;

import java.util.List;

public record EffectiveUnitRules(
    List<String> allowedUnits,
    String defaultUnit,
    boolean stockLimitedMode,
    boolean lockedUnit
) {}
