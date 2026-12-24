package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.StockRules;

public interface StockOverlay extends Overlay<StockRules> {
    @Override
    default int order() { return 2; }
}
