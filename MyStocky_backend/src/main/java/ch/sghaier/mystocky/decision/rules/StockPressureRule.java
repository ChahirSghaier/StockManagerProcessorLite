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
public class StockPressureRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 3;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        boolean hasStockSignal = ctx.hasNodeType("STOCK");
        List<String> topProducts = ctx.getTopProductNames();
        boolean hasOperations = ctx.isHasStockPressureSignal();

        if (!hasStockSignal && topProducts.isEmpty() && !hasOperations) {
            return signals;
        }

        if (hasStockSignal && !topProducts.isEmpty()) {
            DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                    "stock_pressure_top_products",
                    SignalType.RECOMMENDATION,
                    String.format(
                            "Produits \u00e0 forte demande identifi\u00e9s (%s) avec des tensions stock potentielle. V\u00e9rifier les niveaux de r\u00e9approvisionnement.",
                            String.join(", ", topProducts.subList(0, Math.min(3, topProducts.size())))));
            signal.addTrace("topProducts", topProducts.subList(0, Math.min(3, topProducts.size())), "GraphContext.topProductNames");
            signal.addTrace("hasStockSignal", hasStockSignal, "GraphContext.hasNodeType(STOCK)");
            signal.addTrace("trigger", "stock signal + top products present", "StockPressureRule");
            signals.add(signal);
        } else if (hasStockSignal) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "stock_pressure_general",
                    SignalType.RECOMMENDATION,
                    "Pr\u00e9sence de signaux stock. V\u00e9rifier les niveaux des produits r\u00e9guli\u00e8rement achet\u00e9s par ce client.");
            signal.addTrace("hasStockSignal", hasStockSignal, "GraphContext.hasNodeType(STOCK)");
            signal.addTrace("trigger", "stock signal without top products", "StockPressureRule");
            signals.add(signal);
        }

        if (hasOperations && ctx.getTotalInvoices() > 10 && ctx.getPurchaseFrequencyPerMonth() > 2) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "stock_high_velocity",
                    SignalType.INSIGHT,
                    String.format(
                            "Client \u00e0 haute v\u00e9locit\u00e9 (%d factures, %.1f achats/mois). Les produits r\u00e9guliers n\u00e9cessitent un suivi stock prioritaire.",
                            ctx.getTotalInvoices(), ctx.getPurchaseFrequencyPerMonth()));
            signal.addTrace("totalInvoices", ctx.getTotalInvoices(), "GraphContext.totalInvoices");
            signal.addTrace("frequencyPerMonth", ctx.getPurchaseFrequencyPerMonth(), "GraphContext.purchaseFrequencyPerMonth");
            signal.addTrace("hasOperations", hasOperations, "GraphContext.isHasStockPressureSignal");
            signal.addTrace("trigger", "high velocity: invoices > 10 AND frequency > 2", "StockPressureRule");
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
