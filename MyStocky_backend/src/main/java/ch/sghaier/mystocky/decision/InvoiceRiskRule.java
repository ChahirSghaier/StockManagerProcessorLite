package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import ch.sghaier.mystocky.explain.UnifiedExplainNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
public class InvoiceRiskRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 15;
    }

    @Override
    public boolean supports(String entityType) {
        return "INVOICE".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        boolean hasPricingDivergence = ctx.hasNodeType("PRICING");
        if (hasPricingDivergence) {
            Optional<UnifiedExplainNode> pricingNode = ctx.findNode("PRICING");
            double drift = 0;
            if (pricingNode.isPresent()) {
                String msg = pricingNode.get().getMessage();
                if (msg != null && msg.contains("Écart total")) {
                    String[] parts = msg.split(":");
                    if (parts.length > 1) {
                        try {
                            drift = Double.parseDouble(parts[parts.length - 1].trim().replace(",", "."));
                        } catch (NumberFormatException ignored) {}
                    }
                }
            }

            RiskLevel risk = drift > 10 ? RiskLevel.HIGH : drift > 1 ? RiskLevel.MEDIUM : RiskLevel.LOW;
            signals.add(DecisionSignal.builder()
                    .label("invoice_pricing_divergence")
                    .type(drift > 1 ? SignalType.ALERT : SignalType.INSIGHT)
                    .priority(getPriority())
                    .riskLevel(risk)
                    .message("Écart de prix détecté sur la facture"
                            + (drift > 0 ? " (drift total: " + String.format("%.3f", drift) + ")" : ""))
                    .build());
        }

        if (ctx.getCorrelationScore() > 0.5) {
            signals.add(DecisionSignal.builder()
                    .label("invoice_high_correlation")
                    .type(SignalType.INSIGHT)
                    .priority(getPriority() + 10)
                    .riskLevel(RiskLevel.LOW)
                    .message("Facture avec corrélation multi-domaine (" + ctx.getCorrelationScore() + ") — cohérence renforcée")
                    .build());
        }

        return signals;
    }
}
