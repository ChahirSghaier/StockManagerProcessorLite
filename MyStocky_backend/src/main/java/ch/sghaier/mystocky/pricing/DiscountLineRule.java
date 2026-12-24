package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class DiscountLineRule implements PricingRule {

    @Override
    public String ruleId() {
        return "DISCOUNT_LINE";
    }

    @Override
    public int priority() {
        return 30;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        return line.getDiscountType() != null && line.getDiscountValue() != null
                && line.getDiscountValue().compareTo(BigDecimal.ZERO) > 0;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        BigDecimal unitPrice = current.getUnitPrice();
        BigDecimal discountAmount;

        if ("PERCENT".equals(line.getDiscountType())) {
            BigDecimal raw = unitPrice.multiply(line.getQuantity());
            discountAmount = raw.multiply(line.getDiscountValue()).divide(BigDecimal.valueOf(100));
        } else if ("FIXED".equals(line.getDiscountType())) {
            discountAmount = line.getDiscountValue();
        } else {
            discountAmount = BigDecimal.ZERO;
        }

        return new PricingEffect(
                "MANUAL_DISCOUNT",
                line.getDiscountValue(),
                discountAmount,
                "DISCOUNT_LINE." + line.getDiscountType(),
                line.getDiscountType() + " discount of " + line.getDiscountValue()
                        + " → amount=" + discountAmount,
                d -> {
                    d.setDiscountType(line.getDiscountType());
                    d.setDiscountValue(line.getDiscountValue());
                    d.setDiscountAmount(discountAmount);
                    d.setSource(PricingSource.DISCOUNT_LINE);
                    d.setRuleCode("DISCOUNT_LINE." + line.getDiscountType());
                });
    }
}
