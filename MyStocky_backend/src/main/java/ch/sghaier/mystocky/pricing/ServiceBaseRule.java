package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class ServiceBaseRule implements PricingRule {

    @Override
    public String ruleId() {
        return "SERVICE_CATALOG";
    }

    @Override
    public int priority() {
        return 20;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        return line.getType() == InvoiceLineType.SERVICE;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        BigDecimal unitPrice = resolveServicePrice(line, context);
        return new PricingEffect(
                "BASE_PRICE",
                null,
                unitPrice,
                "SERVICE_CATALOG",
                "Service catalog price for " + line.getServiceCode(),
                d -> {
                    d.setUnitPrice(unitPrice);
                    d.setTotal(unitPrice.multiply(line.getQuantity()));
                    d.setSource(PricingSource.SERVICE_CATALOG);
                    d.setRuleCode("SERVICE_CATALOG." + line.getType().name());
                });
    }

    private BigDecimal resolveServicePrice(PricingLine line, PricingContext context) {
        if (context.getServiceSnapshot() != null) {
            Object price = context.getServiceSnapshot().get(line.getServiceCode());
            if (price instanceof BigDecimal) return (BigDecimal) price;
            if (price instanceof Number) return BigDecimal.valueOf(((Number) price).doubleValue());
        }
        return BigDecimal.ZERO;
    }
}
