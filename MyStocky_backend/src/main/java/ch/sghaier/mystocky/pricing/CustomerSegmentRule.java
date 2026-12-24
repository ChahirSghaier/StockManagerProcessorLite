package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class CustomerSegmentRule implements PricingRule {

    @Override
    public String ruleId() {
        return "SEGMENT";
    }

    @Override
    public int priority() {
        return 40;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        CustomerSnapshot customer = context.getCustomer();
        return customer != null && customer.hasSegmentOverride()
                && resolveSegmentPrice(line, customer, context) != null;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        CustomerSnapshot customer = context.getCustomer();
        BigDecimal segmentPrice = resolveSegmentPrice(line, customer, context);
        BigDecimal oldPrice = current.getUnitPrice();

        return new PricingEffect(
                "SEGMENT_OVERRIDE",
                oldPrice,
                segmentPrice,
                "SEGMENT." + customer.getSegment(),
                "Segment " + customer.getSegment() + " overrides base price "
                        + oldPrice + " → " + segmentPrice,
                d -> {
                    d.setUnitPrice(segmentPrice);
                    d.setTotal(segmentPrice.multiply(line.getQuantity()));
                    d.setSource(PricingSource.INVOICE_OVERRIDE);
                    d.setRuleCode("SEGMENT." + customer.getSegment());
                });
    }

    private BigDecimal resolveSegmentPrice(PricingLine line, CustomerSnapshot customer, PricingContext context) {
        Map<String, Object> segmentPrices = segmentPricesFromContext(context);
        if (segmentPrices == null) return null;
        String key = line.getProductId() != null ? line.getProductId() : line.getServiceCode();
        if (key == null) return null;
        String segmentKey = customer.getSegment() + "::" + key;
        Object price = segmentPrices.get(segmentKey);
        if (price instanceof BigDecimal) return (BigDecimal) price;
        if (price instanceof Number) return BigDecimal.valueOf(((Number) price).doubleValue());
        return null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> segmentPricesFromContext(PricingContext context) {
        if (context.getRuntimeFlags() == null) return null;
        Object raw = context.getRuntimeFlags().get("segmentPrices");
        if (raw instanceof Map) return (Map<String, Object>) raw;
        return null;
    }
}
