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
public class VipOpportunityRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 4;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        double frequency = ctx.getPurchaseFrequencyPerMonth();
        double avgBasket = ctx.getAverageBasket();
        String loyalty = ctx.getCustomerLoyaltyLevel();
        LocalDate lastPurchase = ctx.getLastPurchaseDate();

        if (frequency <= 0 || avgBasket <= 0) return signals;

        boolean isActive = lastPurchase == null
                || ChronoUnit.DAYS.between(lastPurchase, LocalDate.now()) < 30;

        if (!isActive) return signals;

        boolean highFrequency = frequency > 3;
        boolean highBasket = avgBasket > 300;
        boolean goldLoyalty = "GOLD".equalsIgnoreCase(loyalty);

        if (highFrequency && highBasket && goldLoyalty) {
            DecisionSignal signal = buildSignal(RiskLevel.HIGH,
                    "vip_opportunity_premium",
                    SignalType.RECOMMENDATION,
                    String.format(
                            "Client premium actif : %.1f achats/mois, panier moyen %.0f TND, fid\u00e9lit\u00e9 GOLD. Opportunit\u00e9 d'upsell et traitement prioritaire.",
                            frequency, avgBasket));
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("averageBasket", avgBasket, "GraphContext.averageBasket");
            signal.addTrace("loyaltyLevel", loyalty, "GraphContext.customerLoyaltyLevel");
            signal.addTrace("active", true, "VipOpportunityRule");
            signal.addTrace("trigger", "frequency > 3 AND basket > 300 AND loyalty = GOLD AND active", "VipOpportunityRule");
            signals.add(signal);
        } else if (highFrequency && highBasket) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "vip_opportunity_high_value",
                    SignalType.RECOMMENDATION,
                    String.format(
                            "Client \u00e0 forte valeur : %.1f achats/mois, panier moyen %.0f TND. \u00c9ligible programme fid\u00e9lit\u00e9 premium.",
                            frequency, avgBasket));
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("averageBasket", avgBasket, "GraphContext.averageBasket");
            signal.addTrace("trigger", "frequency > 3 AND basket > 300", "VipOpportunityRule");
            signals.add(signal);
        } else if (goldLoyalty && highFrequency) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "vip_opportunity_loyal_frequent",
                    SignalType.RECOMMENDATION,
                    String.format(
                            "Client fid\u00e8le GOLD avec %.1f achats/mois. Proposer des offres exclusives pour augmenter le panier moyen.",
                            frequency));
            signal.addTrace("frequencyPerMonth", frequency, "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("loyaltyLevel", loyalty, "GraphContext.customerLoyaltyLevel");
            signal.addTrace("trigger", "loyalty = GOLD AND frequency > 3", "VipOpportunityRule");
            signals.add(signal);
        } else if (highBasket && goldLoyalty) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "vip_opportunity_high_spender",
                    SignalType.INSIGHT,
                    String.format(
                            "Client GOLD avec panier \u00e9lev\u00e9 (%.0f TND) mais fr\u00e9quence mod\u00e9r\u00e9e. Campagne de r\u00e9activation \u00e0 envisager.",
                            avgBasket));
            signal.addTrace("averageBasket", avgBasket, "GraphContext.averageBasket");
            signal.addTrace("loyaltyLevel", loyalty, "GraphContext.customerLoyaltyLevel");
            signal.addTrace("trigger", "basket > 300 AND loyalty = GOLD", "VipOpportunityRule");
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
