package ch.sghaier.mystocky.pricing;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DefaultPricingDecisionEngine implements PricingDecisionEngine {

    static final String VERSION = "kernel-1.0";

    private final PricingPipeline pipeline;

    @Override
    public PricingDecision compute(PricingLine line, PricingContext context) {
        PricingDecision decision = pipeline.execute(line, context);
        decision.setEngineVersion(VERSION);
        return decision;
    }
}
