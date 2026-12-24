package ch.sghaier.mystocky.dto.rule;

import java.math.BigDecimal;
import java.util.Map;

public record PricingRules(
    Map<String, BigDecimal> unitPrices,
    String defaultUnit,
    BigDecimal unitPrice,
    String pricingSource
) {
    public PricingRules {
        if (unitPrices == null) unitPrices = Map.of();
        if (defaultUnit == null || defaultUnit.isBlank()) defaultUnit = "piece";
        if (pricingSource == null || pricingSource.isBlank()) pricingSource = "PRODUCT";
    }

    public static PricingRules empty() {
        return new PricingRules(Map.of(), "piece", null, "PRODUCT");
    }
}
