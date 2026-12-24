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
public class DiscountDependencyRule implements DecisionRule {

    @Override
    public int getPriority() {
        return 5;
    }

    @Override
    public boolean supports(String entityType) {
        return "CUSTOMER".equals(entityType);
    }

    @Override
    public List<DecisionSignal> evaluate(GraphContext ctx) {
        List<DecisionSignal> signals = new ArrayList<>();

        double discountRatio = ctx.getDiscountUsageRatio();
        int totalInvoices = ctx.getTotalInvoices();
        double avgBasket = ctx.getAverageBasket();
        String segment = ctx.getCustomerSegment();

        if (discountRatio <= 0 || totalInvoices < 3) return signals;

        double discountPct = discountRatio * 100;

        if (discountPct > 60 && totalInvoices >= 3) {
            if (discountPct > 80 && totalInvoices >= 5) {
                DecisionSignal signal = buildSignal(RiskLevel.MEDIUM,
                        "discount_dependency_critical",
                        SignalType.INSIGHT,
                        String.format(
                                "D\u00e9pendance critique aux remises : %.0f%% des factures avec r\u00e9duction sur %d transactions. " +
                                "Le client n'ach\u00e8te quasi exclusivement qu'en p\u00e9riode de promotion.",
                                discountPct, totalInvoices));
                signal.addTrace("discountPct", discountPct, "GraphContext.discountUsageRatio");
                signal.addTrace("totalInvoices", totalInvoices, "GraphContext.totalInvoices");
                signal.addTrace("threshold", 80, "DiscountDependencyRule");
                signal.addTrace("trigger", "discount > 80% AND invoices >= 5", "DiscountDependencyRule");
                signals.add(signal);
            } else {
                String segmentInfo = segment != null ? " Segment: " + segment + "." : "";
                DecisionSignal signal = buildSignal(RiskLevel.LOW,
                        "discount_dependency_high",
                        SignalType.INSIGHT,
                        String.format(
                                "Forte d\u00e9pendance aux remises : %.0f%% des factures avec r\u00e9duction.%s " +
                                "Sensibilit\u00e9 au prix \u00e9lev\u00e9e.",
                                discountPct, segmentInfo));
                signal.addTrace("discountPct", discountPct, "GraphContext.discountUsageRatio");
                signal.addTrace("totalInvoices", totalInvoices, "GraphContext.totalInvoices");
                signal.addTrace("threshold", 60, "DiscountDependencyRule");
                signal.addTrace("trigger", "discount > 60% AND invoices >= 3", "DiscountDependencyRule");
                signals.add(signal);
            }
        } else if (discountPct > 40 && totalInvoices >= 5
                && "VIP".equalsIgnoreCase(segment)) {
            DecisionSignal signal = buildSignal(RiskLevel.LOW,
                    "discount_dependency_vip",
                    SignalType.INSIGHT,
                    String.format(
                            "Client VIP avec %.0f%% de transactions remis\u00e9es. La strat\u00e9gie de remise cibl\u00e9e fonctionne mais " +
                            "n\u00e9cessite un suivi de la marge.",
                            discountPct));
            signal.addTrace("discountPct", discountPct, "GraphContext.discountUsageRatio");
            signal.addTrace("totalInvoices", totalInvoices, "GraphContext.totalInvoices");
            signal.addTrace("segment", segment, "GraphContext.customerSegment");
            signal.addTrace("threshold", 40, "DiscountDependencyRule");
            signal.addTrace("trigger", "discount > 40% AND VIP segment", "DiscountDependencyRule");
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
