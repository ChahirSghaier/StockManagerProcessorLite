package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class PricingComparator {

    static final BigDecimal THRESHOLD = new BigDecimal("0.01");

    public ComparisonResult compare(BigDecimal actualUnitPrice, PricingDecision decision) {
        BigDecimal computed = decision.getUnitPrice();
        BigDecimal diff = actualUnitPrice.subtract(computed).abs();
        boolean divergent = diff.compareTo(THRESHOLD) > 0;

        String reason = null;
        if (divergent) {
            reason = String.format("L1=%.3f vs L2=%.3f (diff=%.3f, source=%s)",
                    actualUnitPrice, computed, diff, decision.getSource());
        }
        return new ComparisonResult(divergent, reason);
    }

    public record ComparisonResult(boolean divergent, String reason) {}
}
