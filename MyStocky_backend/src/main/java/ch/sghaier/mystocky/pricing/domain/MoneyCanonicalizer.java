package ch.sghaier.mystocky.pricing.domain;

import java.math.RoundingMode;
import java.util.Objects;

/** Applies currency scale at an explicit application/domain boundary, never in persistence. */
public final class MoneyCanonicalizer {
    private final CurrencyScalePolicy scalePolicy;

    public MoneyCanonicalizer(CurrencyScalePolicy scalePolicy) {
        this.scalePolicy = Objects.requireNonNull(scalePolicy, "scalePolicy is required");
    }

    public Money canonicalizeExact(Money money) {
        int scale = requireWritableMoney(money);
        if (money.amount().scale() > scale) {
            throw new IllegalArgumentException("Money scale exceeds " + money.currency().code() + " scale " + scale);
        }
        return new Money(money.amount().setScale(scale, RoundingMode.UNNECESSARY), money.currency(), money.priceBasis());
    }

    public Money roundHalfUp(Money money) {
        int scale = requireWritableMoney(money);
        return new Money(money.amount().setScale(scale, RoundingMode.HALF_UP), money.currency(), money.priceBasis());
    }

    private int requireWritableMoney(Money money) {
        Objects.requireNonNull(money, "money is required");
        if (money.priceBasis() == PriceBasis.LEGACY_UNKNOWN) {
            throw new IllegalArgumentException("LEGACY_UNKNOWN Money cannot be canonicalized for a new write");
        }
        return scalePolicy.scaleFor(money.currency());
    }
}
