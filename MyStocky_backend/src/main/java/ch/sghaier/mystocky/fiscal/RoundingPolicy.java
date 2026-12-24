package ch.sghaier.mystocky.fiscal;

import ch.sghaier.mystocky.fiscal.currency.CurrencyDefinition;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/**
 * Politique canonique de précision et d'arrondi contractuel (S20.1-B).
 * Découple formellement l'échelle décimale (scale) de l'incrément d'arrondi (roundingIncrement).
 */
public record RoundingPolicy(
        int scale,
        BigDecimal roundingIncrement,
        RoundingMode roundingMode
) {
    public static final RoundingPolicy DEFAULT_TN = new RoundingPolicy(3, new BigDecimal("0.001"), RoundingMode.HALF_UP);
    public static final RoundingPolicy DEFAULT_STANDARD = new RoundingPolicy(2, new BigDecimal("0.01"), RoundingMode.HALF_UP);

    public RoundingPolicy(int scale, RoundingMode roundingMode) {
        this(scale, defaultIncrementForScale(scale), roundingMode);
    }

    public RoundingPolicy {
        Objects.requireNonNull(roundingMode, "RoundingMode must not be null");
        if (scale < 0 || scale > 6) {
            throw new IllegalArgumentException("Scale must be between 0 and 6, got: " + scale);
        }
        if (roundingIncrement == null) {
            roundingIncrement = defaultIncrementForScale(scale);
        }
        if (roundingIncrement.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Rounding increment must be strictly positive, got: " + roundingIncrement);
        }
    }

    public static RoundingPolicy fromCurrency(CurrencyDefinition currency, RoundingMode roundingMode) {
        Objects.requireNonNull(currency, "CurrencyDefinition must not be null");
        RoundingMode mode = roundingMode != null ? roundingMode : RoundingMode.HALF_UP;
        return new RoundingPolicy(currency.decimalDigits(), currency.roundingIncrement(), mode);
    }

    public static RoundingPolicy fromCurrency(CurrencyDefinition currency) {
        return fromCurrency(currency, RoundingMode.HALF_UP);
    }

    private static BigDecimal defaultIncrementForScale(int scale) {
        return BigDecimal.ONE.movePointLeft(scale);
    }

    /**
     * Applique l'arrondi contractuel sur la valeur en respectant l'incrément et le mode d'arrondi :
     * (value / increment) arrondi selon roundingMode * increment, puis formaté à l'échelle scale.
     */
    public BigDecimal round(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(scale, roundingMode);
        }
        return value.divide(roundingIncrement, 0, roundingMode)
                .multiply(roundingIncrement)
                .setScale(scale, roundingMode);
    }
}
