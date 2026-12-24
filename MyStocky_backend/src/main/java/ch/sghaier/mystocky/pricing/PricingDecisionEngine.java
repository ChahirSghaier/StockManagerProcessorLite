package ch.sghaier.mystocky.pricing;

public interface PricingDecisionEngine {

    PricingDecision compute(PricingLine line, PricingContext context);
}
