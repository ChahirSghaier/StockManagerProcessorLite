package ch.sghaier.mystocky.decision.rules;

import ch.sghaier.mystocky.decision.DecisionRule;
import ch.sghaier.mystocky.decision.DecisionSignal;
import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import ch.sghaier.mystocky.decision.GraphContext;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class ChurnRiskRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 1;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        LocalDate lastPurchase = ctx.getLastPurchaseDate();
        double frequency = ctx.getPurchaseFrequencyPerMonth();
        double avgBasket = ctx.getAverageBasket();
        double revenueTier = ctx.getRevenueTier();

        if (lastPurchase == null) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "churn_insufficient_data",
                    SignalType.INSIGHT,
                    "Donn\u00e9es insuffisantes pour \u00e9valuer le risque de churn");
            signal.addTrace("lastPurchase", null, "GraphContext");
            signals.add(signal);
            return signals;
        }

        long daysSinceLastPurchase = ChronoUnit.DAYS.between(lastPurchase, LocalDate.now());

        boolean frequencyDeclining = frequency < 0.5;
        boolean basketDeclining = avgBasket > 0 && revenueTier >= 2 && avgBasket < 100;

        if (daysSinceLastPurchase > 90 && frequency == 0.0) {
            DecisionSignal signal = buildSignal(RiskLevel.HIGH,
                    "churn_high_inactive",
                    SignalType.ALERT,
                    String.format(
                            "Client inactif depuis %d jours sans aucun achat r\u00e9cent. Risque de churn \u00e9lev\u00e9.",
                            daysSinceLastPurchase));
            signal.addTrace("daysSinceLastPurchase", daysSinceLastPurchase, "GraphContext.lastPurchaseDate");
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("threshold", 90, "ChurnRiskRule");
            signal.addTrace("trigger", "inactive > 90d AND frequency = 0", "ChurnRiskRule");
            signals.add(signal);
        } else if (daysSinceLastPurchase > 90 && frequencyDeclining) {
            DecisionSignal signal = buildSignal(RiskLevel.HIGH,
                    "churn_high_decreasing",
                    SignalType.ALERT,
                    String.format(
                            "Client inactif depuis %d jours avec fr\u00e9quence d\u00e9croissante (%.1f achats/mois). Risque de churn \u00e9lev\u00e9.",
                            daysSinceLastPurchase, frequency));
            signal.addTrace("daysSinceLastPurchase", daysSinceLastPurchase, "GraphContext.lastPurchaseDate");
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("threshold", 90, "ChurnRiskRule");
            signal.addTrace("trigger", "inactive > 90d AND frequency declining", "ChurnRiskRule");
            signals.add(signal);
        } else if (daysSinceLastPurchase > 60 && frequencyDeclining) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "churn_medium",
                    SignalType.ALERT,
                    String.format(
                            "Client inactif depuis %d jours, fr\u00e9quence faible (%.1f achats/mois). Risque de churn mod\u00e9r\u00e9.",
                            daysSinceLastPurchase, frequency));
            signal.addTrace("daysSinceLastPurchase", daysSinceLastPurchase, "GraphContext.lastPurchaseDate");
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("threshold", 60, "ChurnRiskRule");
            signal.addTrace("trigger", "inactive > 60d AND frequency declining", "ChurnRiskRule");
            signals.add(signal);
        } else if (daysSinceLastPurchase > 45 && frequencyDeclining && basketDeclining) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "churn_medium_early",
                    SignalType.ALERT,
                    String.format(
                            "Client inactif depuis %d jours avec panier d\u00e9croissant (%.0f TND). Signes pr\u00e9coces de churn.",
                            daysSinceLastPurchase, avgBasket));
            signal.addTrace("daysSinceLastPurchase", daysSinceLastPurchase, "GraphContext.lastPurchaseDate");
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("averageBasket", avgBasket, "GraphContext.averageBasket");
            signal.addTrace("threshold", 45, "ChurnRiskRule");
            signal.addTrace("trigger", "inactive > 45d AND frequency declining AND basket declining", "ChurnRiskRule");
            signals.add(signal);
        } else if (daysSinceLastPurchase > 30 && frequency < 0.3) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "churn_low_engagement",
                    SignalType.INSIGHT,
                    String.format(
                            "Engagement faible : %.1f achats/mois, dernier achat il y a %d jours.",
                            frequency, daysSinceLastPurchase));
            signal.addTrace("daysSinceLastPurchase", daysSinceLastPurchase, "GraphContext.lastPurchaseDate");
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("threshold", 30, "ChurnRiskRule");
            signal.addTrace("trigger", "inactive > 30d AND frequency < 0.3", "ChurnRiskRule");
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
