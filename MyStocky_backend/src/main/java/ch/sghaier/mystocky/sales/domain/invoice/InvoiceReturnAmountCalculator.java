package ch.sghaier.mystocky.sales.domain.invoice;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class InvoiceReturnAmountCalculator {
    private static final int MONEY_SCALE = 3;
    private static final RoundingMode ROUNDING = RoundingMode.HALF_UP;

    private InvoiceReturnAmountCalculator() {
    }

    public static Amounts calculate(BigDecimal unitPrice, BigDecimal quantity, Boolean taxable,
                                    BigDecimal requestedRate, Boolean priceTtcIncluded) {
        boolean isTaxable = Boolean.TRUE.equals(taxable);
        BigDecimal rate = isTaxable ? normalizeRate(requestedRate) : BigDecimal.ZERO;
        boolean isTtcIncluded = isTaxable && Boolean.TRUE.equals(priceTtcIncluded)
                && rate.compareTo(BigDecimal.ZERO) > 0;
        BigDecimal subtotal = safe(unitPrice).multiply(safe(quantity)).setScale(MONEY_SCALE, ROUNDING);

        BigDecimal totalHt;
        BigDecimal tax;
        BigDecimal totalTtc;
        if (isTtcIncluded) {
            totalTtc = subtotal;
            totalHt = totalTtc.divide(BigDecimal.ONE.add(rate), 12, ROUNDING)
                    .setScale(MONEY_SCALE, ROUNDING);
            tax = totalTtc.subtract(totalHt);
        } else {
            totalHt = subtotal;
            tax = isTaxable
                    ? totalHt.multiply(rate).setScale(MONEY_SCALE, ROUNDING)
                    : BigDecimal.ZERO.setScale(MONEY_SCALE, ROUNDING);
            totalTtc = totalHt.add(tax).setScale(MONEY_SCALE, ROUNDING);
        }
        return new Amounts(totalHt, tax, totalTtc, isTaxable, rate, isTtcIncluded);
    }

    private static BigDecimal normalizeRate(BigDecimal rate) {
        if (rate == null || rate.compareTo(BigDecimal.ZERO) <= 0) return BigDecimal.ZERO;
        return rate.compareTo(BigDecimal.ONE) > 0
                ? rate.divide(new BigDecimal("100"), 6, ROUNDING) : rate;
    }

    private static BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    public record Amounts(BigDecimal totalHt, BigDecimal tax, BigDecimal totalTtc,
                          Boolean taxable, BigDecimal taxRate, Boolean taxIncluded) {
    }
}
