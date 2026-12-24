package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.DiscountRules;
import ch.sghaier.mystocky.dto.rule.PricingRules;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
public class DefaultDiscountOverlay implements DiscountOverlay {

    @Override
    public DiscountRules apply(ProductContextBuilder builder) {
        PricingRules pricing = builder.pricing().getRules();
        BigDecimal basePrice = pricing != null ? pricing.unitPrice() : BigDecimal.ZERO;

        BigDecimal clientDiscount = resolveClientDiscount(builder.getContext().clientId());
        String discountSource = "NONE";
        BigDecimal percentDiscount = BigDecimal.ZERO;
        BigDecimal fixedDiscount = BigDecimal.ZERO;

        if (clientDiscount != null && clientDiscount.compareTo(BigDecimal.ZERO) > 0) {
            percentDiscount = clientDiscount;
            discountSource = "CLIENT";
        }

        BigDecimal finalUnitPrice = basePrice;

        if (percentDiscount.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal discountAmount = basePrice.multiply(percentDiscount)
                .divide(BigDecimal.valueOf(100), BigDecimal.ROUND_HALF_UP);
            finalUnitPrice = basePrice.subtract(discountAmount);
            if (finalUnitPrice.compareTo(BigDecimal.ZERO) < 0) {
                finalUnitPrice = BigDecimal.ZERO;
            }
        }

        if (fixedDiscount.compareTo(BigDecimal.ZERO) > 0) {
            finalUnitPrice = finalUnitPrice.subtract(fixedDiscount);
            if (finalUnitPrice.compareTo(BigDecimal.ZERO) < 0) {
                finalUnitPrice = BigDecimal.ZERO;
            }
        }

        DiscountRules rules = new DiscountRules(percentDiscount, fixedDiscount, finalUnitPrice, discountSource);
        builder.discount().setRules(rules);
        builder.trace("DefaultDiscountOverlay", "source=" + discountSource + " pct=" + percentDiscount + " final=" + finalUnitPrice);
        return rules;
    }

    protected BigDecimal resolveClientDiscount(String clientId) {
        return null;
    }
}
