package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;

public record TaxResolutionContext(
    boolean vatApplicable,
    BigDecimal vatRate,
    TaxSource source
) {
    public static final TaxResolutionContext VAT_DISABLED = new TaxResolutionContext(false, BigDecimal.ZERO, TaxSource.PRODUCT);
}
