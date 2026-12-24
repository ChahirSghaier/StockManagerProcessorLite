package ch.sghaier.mystocky.dto.rule;

import java.math.BigDecimal;

public record DiscountRules(
    BigDecimal percentDiscount,
    BigDecimal fixedDiscount,
    BigDecimal finalUnitPrice,
    String discountSource
) {
    public DiscountRules {
        if (percentDiscount == null) percentDiscount = BigDecimal.ZERO;
        if (fixedDiscount == null) fixedDiscount = BigDecimal.ZERO;
        if (finalUnitPrice == null) finalUnitPrice = BigDecimal.ZERO;
        if (discountSource == null || discountSource.isBlank()) discountSource = "NONE";
    }

    public static DiscountRules none(BigDecimal unitPrice) {
        return new DiscountRules(BigDecimal.ZERO, BigDecimal.ZERO, unitPrice, "NONE");
    }
}
