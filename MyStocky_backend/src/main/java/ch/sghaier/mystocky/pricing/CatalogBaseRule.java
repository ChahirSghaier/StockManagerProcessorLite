package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class CatalogBaseRule implements PricingRule {

    @Override
    public String ruleId() {
        return "PRODUCT_BASE";
    }

    @Override
    public int priority() {
        return 10;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        return line.getType() == InvoiceLineType.PRODUCT;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        BigDecimal unitPrice = resolveBasePrice(line, context);
        return new PricingEffect(
                "BASE_PRICE",
                null,
                unitPrice,
                "PRODUCT_BASE",
                "Catalog price for product " + line.getProductId(),
                d -> {
                    d.setUnitPrice(unitPrice);
                    d.setTotal(unitPrice.multiply(line.getQuantity()));
                    d.setSource(PricingSource.PRODUCT_BASE);
                    d.setRuleCode("PRODUCT_BASE." + line.getType().name());
                });
    }

    private BigDecimal resolveBasePrice(PricingLine line, PricingContext context) {
        if (context.getStockSnapshot() != null) {
            Object price = context.getStockSnapshot().get(line.getProductId());
            if (price instanceof BigDecimal) return (BigDecimal) price;
            if (price instanceof Number) return BigDecimal.valueOf(((Number) price).doubleValue());
        }
        return BigDecimal.ZERO;
    }
}
