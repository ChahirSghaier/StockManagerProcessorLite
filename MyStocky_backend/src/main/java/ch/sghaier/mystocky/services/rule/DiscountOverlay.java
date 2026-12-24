package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.DiscountRules;

public interface DiscountOverlay extends Overlay<DiscountRules> {
    @Override
    default int order() { return 4; }
}
