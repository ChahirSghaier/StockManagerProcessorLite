package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.decision.DecisionSignal.RiskLevel;
import ch.sghaier.mystocky.decision.DecisionSignal.SignalType;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class StockAlertRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 20;
    }

    @Override
    public boolean supports(String entityType) {
        return "STOCK".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        if (ctx.isHasStockPressureSignal()) {
            double severity = ctx.getCorrelationScore();
            signals.add(DecisionSignal.builder()
                    .label("stock_pressure_alert")
                    .type(severity > 0.6 ? SignalType.ALERT : SignalType.RECOMMENDATION)
                    .priority(getPriority())
                    .riskLevel(severity > 0.6 ? RiskLevel.HIGH : RiskLevel.MEDIUM)
                    .message("Pression détectée sur le stock"
                            + (severity > 0.6 ? " — risque de rupture imminent" : " — surveiller les niveaux"))
                    .build());
        }

        if (ctx.getGroupedByTheme().containsKey("OPERATIONS")) {
            signals.add(DecisionSignal.builder()
                    .label("stock_operations_active")
                    .type(SignalType.INSIGHT)
                    .priority(getPriority() + 10)
                    .riskLevel(RiskLevel.LOW)
                    .message("Opérations de stock récentes détectées — " + ctx.getCorrelationScore() + " corrélation")
                    .build());
        }

        return signals;
    }
}
