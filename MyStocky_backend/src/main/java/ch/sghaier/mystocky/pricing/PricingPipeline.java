package ch.sghaier.mystocky.pricing;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PricingPipeline {

    private final RuleEngine ruleEngine;

    public PricingDecision execute(PricingLine line, PricingContext context) {
        PricingDecision decision = PricingDecision.empty();
        decision.setId(UUID.randomUUID().toString());
        decision.setLineId(line.getId());
        decision.setInvoiceId(line.getInvoiceId());
        decision.setType(line.getType());
        decision.setProductId(line.getProductId());
        decision.setServiceCode(line.getServiceCode());
        decision.setQuantity(line.getQuantity());
        decision.setContext(Map.of(
                "taxEnabled", context.isTaxEnabled(),
                "currency", context.getCurrency()));

        ruleEngine.evaluate(line, context, decision);

        decision.setComputedAt(LocalDateTime.now());
        return decision;
    }
}
