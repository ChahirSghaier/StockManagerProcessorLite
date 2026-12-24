package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.PricingRules;

public interface PricingOverlay extends Overlay<PricingRules> {
    @Override
    default int order() { return 3; }
}
