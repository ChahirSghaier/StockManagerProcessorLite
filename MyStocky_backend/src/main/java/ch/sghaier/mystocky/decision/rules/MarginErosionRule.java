package ch.sghaier.mystocky.decision.rules;

import ch.sghaier.mystocky.decision.DecisionRule;
import ch.sghaier.mystocky.decision.DecisionSignal;
import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import ch.sghaier.mystocky.decision.GraphContext;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class MarginErosionRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 2;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        double discountRatio = ctx.getDiscountUsageRatio();
        double revenueTier = ctx.getRevenueTier();
        double avgBasket = ctx.getAverageBasket();
        String loyalty = ctx.getCustomerLoyaltyLevel();
        double totalRevenue = ctx.getTotalRevenue();

        if (discountRatio <= 0) return signals;

        double loyaltyMultiplier = 1.0;
        if ("GOLD".equalsIgnoreCase(loyalty)) loyaltyMultiplier = 1.3;
        else if ("SILVER".equalsIgnoreCase(loyalty)) loyaltyMultiplier = 1.15;

        double weightedRisk = discountRatio * revenueTier * loyaltyMultiplier;

        if (weightedRisk > 0.6 && totalRevenue > 5000) {
            DecisionSignal signal = buildSignal(RiskLevel.HIGH,
                    "margin_erosion_high",
                    SignalType.ALERT,
                    String.format(
                            "Risque d'\u00e9rosion de marge \u00e9lev\u00e9. Ratio remises: %.0f%%, pond\u00e9r\u00e9 par chiffre d'affaires (%.0f TND) et fid\u00e9lit\u00e9 (%s).",
                            discountRatio * 100, totalRevenue,
                            loyalty != null ? loyalty : "N/A"));
            signal.addTrace("discountRatio", discountRatio, "GraphContext.discountUsageRatio");
            signal.addTrace("weightedRisk", weightedRisk, "MarginErosionRule");
            signal.addTrace("totalRevenue", totalRevenue, "GraphContext.totalRevenue");
            signal.addTrace("loyaltyLevel", loyalty, "GraphContext.customerLoyaltyLevel");
            signal.addTrace("revenueTier", revenueTier, "GraphContext.revenueTier");
            signal.addTrace("threshold", 0.6, "MarginErosionRule");
            signals.add(signal);
        } else if (weightedRisk > 0.3 && totalRevenue > 2000) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "margin_erosion_medium",
                    SignalType.ALERT,
                    String.format(
                            "Risque mod\u00e9r\u00e9 d'\u00e9rosion de marge. Ratio remises: %.0f%%, CA: %.0f TND.",
                            discountRatio * 100, totalRevenue));
            signal.addTrace("discountRatio", discountRatio, "GraphContext.discountUsageRatio");
            signal.addTrace("weightedRisk", weightedRisk, "MarginErosionRule");
            signal.addTrace("totalRevenue", totalRevenue, "GraphContext.totalRevenue");
            signal.addTrace("threshold", 0.3, "MarginErosionRule");
            signals.add(signal);
        } else if (weightedRisk > 0.15 && avgBasket > 200) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "margin_erosion_low",
                    SignalType.INSIGHT,
                    String.format(
                            "Utilisation fr\u00e9quente de remises (%.0f%% des transactions) sur un panier moyen de %.0f TND. Surveiller l'\u00e9volution.",
                            discountRatio * 100, avgBasket));
            signal.addTrace("discountRatio", discountRatio, "GraphContext.discountUsageRatio");
            signal.addTrace("weightedRisk", weightedRisk, "MarginErosionRule");
            signal.addTrace("averageBasket", avgBasket, "GraphContext.averageBasket");
            signal.addTrace("threshold", 0.15, "MarginErosionRule");
            signals.add(signal);
        }

        return signals;
    }

    private DecisionSignal buildSignal(RiskLevel risk, String label, SignalType type, String message) {
        return DecisionSignal.builder()
                .label(label)
                .type(type)
                .priority(getPriority())
                .riskLevel(risk)
                .message(message)
                .ruleName(getClass().getSimpleName())
                .build();
    }
}
