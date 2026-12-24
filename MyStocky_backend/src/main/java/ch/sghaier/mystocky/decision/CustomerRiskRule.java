package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class CustomerRiskRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 10;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        if (ctx.getLastPurchaseDate() != null) {
            long daysSinceLast = ChronoUnit.DAYS.between(ctx.getLastPurchaseDate(), LocalDate.now());

            if (daysSinceLast > 180) {
                signals.add(DecisionSignal.builder()
                        .label("customer_risk_inactive")
                        .type(SignalType.ALERT)
                        .priority(getPriority())
                        .riskLevel(RiskLevel.HIGH)
                        .message("Client inactif depuis " + daysSinceLast + " jours — risque de perte")
                        .build());
            } else if (daysSinceLast > 90) {
                signals.add(DecisionSignal.builder()
                        .label("customer_risk_slowing")
                        .type(SignalType.RECOMMENDATION)
                        .priority(getPriority())
                        .riskLevel(RiskLevel.MEDIUM)
                        .message("Client sans achat depuis " + daysSinceLast + " jours — recommander relance")
                        .build());
            }
        }

        if (ctx.getTotalInvoices() <= 1 && ctx.getTotalRevenue() < 100) {
            signals.add(DecisionSignal.builder()
                    .label("customer_risk_low_engagement")
                    .type(SignalType.ALERT)
                    .priority(getPriority() + 5)
                    .riskLevel(RiskLevel.MEDIUM)
                    .message("Client avec engagement minimal (1 facture, CA < 100) — risque de désintérêt")
                    .build());
        }

        if (!ctx.isCustomerActive()) {
            signals.add(DecisionSignal.builder()
                    .label("customer_inactive_flag")
                    .type(SignalType.ALERT)
                    .priority(getPriority() - 5)
                    .riskLevel(RiskLevel.HIGH)
                    .message("Client marqué inactif dans le système")
                    .build());
        }

        if (ctx.getRevenueTier() >= 2.0 && ctx.getLastPurchaseDate() != null
                && ChronoUnit.DAYS.between(ctx.getLastPurchaseDate(), LocalDate.now()) > 60) {
            signals.add(DecisionSignal.builder()
                    .label("customer_high_value_at_risk")
                    .type(SignalType.RECOMMENDATION)
                    .priority(getPriority() - 10)
                    .riskLevel(RiskLevel.HIGH)
                    .message("Client à forte valeur (CA > 10k) sans achat récent — action prioritaire")
                    .build());
        }

        if (ctx.getTotalInvoices() >= 5 && ctx.getPurchaseFrequencyPerMonth() >= 2.0) {
            signals.add(DecisionSignal.builder()
                    .label("customer_loyal_insight")
                    .type(SignalType.INSIGHT)
                    .priority(getPriority() + 10)
                    .riskLevel(RiskLevel.LOW)
                    .message("Client fidèle — " + ctx.getTotalInvoices()
                            + " factures, fréquence " + String.format("%.1f", ctx.getPurchaseFrequencyPerMonth()) + "/mois")
                    .build());
        }

        return signals;
    }
}
