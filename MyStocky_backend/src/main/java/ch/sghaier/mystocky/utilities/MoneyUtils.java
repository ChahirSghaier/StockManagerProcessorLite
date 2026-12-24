package ch.sghaier.mystocky.utilities;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class MoneyUtils {

    public static final int MONEY_SCALE = 3;
    public static final int TAX_SCALE = 6;
    public static final int PERCENT_SCALE = 4;
    public static final RoundingMode ROUNDING = RoundingMode.HALF_UP;

    private MoneyUtils() {}

    public static BigDecimal money(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO;
        return value.setScale(MONEY_SCALE, ROUNDING);
    }

    public static BigDecimal money(BigDecimal value, BigDecimal fallback) {
        return value != null ? money(value) : money(fallback);
    }

    public static BigDecimal tax(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO;
        return value.setScale(TAX_SCALE, ROUNDING);
    }

    public static BigDecimal percent(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO;
        return value.setScale(PERCENT_SCALE, ROUNDING);
    }

    public static BigDecimal mul(BigDecimal a, BigDecimal b) {
        if (a == null || b == null) return BigDecimal.ZERO;
        return a.multiply(b).setScale(MONEY_SCALE, ROUNDING);
    }

    public static BigDecimal mul(BigDecimal a, double b) {
        return mul(a, BigDecimal.valueOf(b));
    }

    public static BigDecimal div(BigDecimal a, BigDecimal b, int scale) {
        if (a == null || b == null || b.compareTo(BigDecimal.ZERO) == 0) return BigDecimal.ZERO;
        return a.divide(b, scale, ROUNDING);
    }

    public static BigDecimal add(BigDecimal a, BigDecimal b) {
        return money(a).add(money(b)).setScale(MONEY_SCALE, ROUNDING);
    }

    public static BigDecimal sub(BigDecimal a, BigDecimal b) {
        return money(a).subtract(money(b)).setScale(MONEY_SCALE, ROUNDING);
    }

    public static BigDecimal max(BigDecimal a, BigDecimal b) {
        if (a == null) return money(b);
        if (b == null) return money(a);
        return money(a.compareTo(b) > 0 ? a : b);
    }

    public static boolean isZero(BigDecimal value) {
        return value == null || value.compareTo(BigDecimal.ZERO) == 0;
    }

    public static boolean isPositive(BigDecimal value) {
        return value != null && value.compareTo(BigDecimal.ZERO) > 0;
    }
}
