package ch.sghaier.mystocky.pricing.domain;

import java.math.BigDecimal;

public record PricingChange(
        BigDecimal purchasePrice,
        BigDecimal salePrice,
        String currencyCode,
        Boolean purchaseTaxIncluded,
        Boolean taxApplicable,
        BigDecimal taxRate
) {
    public boolean hasAnyField() {
        return purchasePrice != null || salePrice != null || currencyCode != null && !currencyCode.isBlank()
                || purchaseTaxIncluded != null || taxApplicable != null || taxRate != null;
    }
}
