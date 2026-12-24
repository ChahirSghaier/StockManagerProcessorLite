package ch.sghaier.mystocky.pricing;

public interface PricingRule {

    String ruleId();

    int priority();

    boolean condition(PricingLine line, PricingContext context);

    PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current);
}
