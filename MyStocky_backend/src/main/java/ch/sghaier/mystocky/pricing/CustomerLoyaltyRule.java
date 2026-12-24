package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class CustomerLoyaltyRule implements PricingRule {

    private static final Map<String, BigDecimal> LOYALTY_DISCOUNT = Map.of(
            "GOLD",   new BigDecimal("10"),
            "SILVER", new BigDecimal("5"),
            "BRONZE", BigDecimal.ZERO
    );

    @Override
    public String ruleId() {
        return "LOYALTY";
    }

    @Override
    public int priority() {
        return 50;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        CustomerSnapshot customer = context.getCustomer();
        if (customer == null || customer.getLoyaltyLevel() == null) return false;

        // Skip if segment already applied segment override (segment wins over loyalty)
        if (context.getCustomer().hasSegmentOverride()) return false;

        BigDecimal pct = LOYALTY_DISCOUNT.getOrDefault(customer.getLoyaltyLevel(), BigDecimal.ZERO);
        return pct.compareTo(BigDecimal.ZERO) > 0;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        CustomerSnapshot customer = context.getCustomer();
        BigDecimal pct = LOYALTY_DISCOUNT.get(customer.getLoyaltyLevel());
        BigDecimal oldUnitPrice = current.getUnitPrice();
        BigDecimal newUnitPrice = oldUnitPrice
                .multiply(BigDecimal.ONE.subtract(pct.divide(BigDecimal.valueOf(100))));
        BigDecimal newTotal = newUnitPrice.multiply(line.getQuantity());

        return new PricingEffect(
                "LOYALTY_DISCOUNT",
                oldUnitPrice,
                newUnitPrice,
                "LOYALTY." + customer.getLoyaltyLevel(),
                "Loyalty " + customer.getLoyaltyLevel() + " -" + pct + "% → "
                        + oldUnitPrice + " → " + newUnitPrice,
                d -> {
                    d.setUnitPrice(newUnitPrice);
                    d.setTotal(newTotal);
                    d.setRuleCode("LOYALTY." + customer.getLoyaltyLevel());
                });
    }
}
