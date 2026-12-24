package ch.sghaier.mystocky.pricing.internal.persistence;

import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/** Exact adapter codec for signed int64 minor units. It never rounds or uses floating point. */
public final class MoneyPersistenceCodec {
    private final CurrencyScalePolicy writePolicy;
    private final Map<String, CurrencyScalePolicy> readablePolicies;

    public MoneyPersistenceCodec(CurrencyScalePolicy writePolicy) {
        this(writePolicy, java.util.List.of(writePolicy));
    }

    public MoneyPersistenceCodec(CurrencyScalePolicy writePolicy, Collection<CurrencyScalePolicy> readablePolicies) {
        this.writePolicy = Objects.requireNonNull(writePolicy, "writePolicy is required");
        Objects.requireNonNull(readablePolicies, "readablePolicies are required");
        Map<String, CurrencyScalePolicy> policies = new LinkedHashMap<>();
        for (CurrencyScalePolicy policy : readablePolicies) {
            CurrencyScalePolicy previous = policies.put(policy.version(), policy);
            if (previous != null) throw new IllegalArgumentException("Duplicate Money scale policy: " + policy.version());
        }
        if (!policies.containsKey(writePolicy.version())) {
            throw new IllegalArgumentException("Readable policies must include the write policy");
        }
        this.readablePolicies = Map.copyOf(policies);
    }

    public MoneyPersistenceValue encode(Money canonicalMoney) {
        Objects.requireNonNull(canonicalMoney, "canonicalMoney is required");
        if (canonicalMoney.priceBasis() == PriceBasis.LEGACY_UNKNOWN) {
            throw new MoneyPersistenceException("LEGACY_UNKNOWN Money cannot be written as Money v2");
        }
        int scale = writePolicy.scaleFor(canonicalMoney.currency());
        if (canonicalMoney.amount().scale() != scale) {
            throw new MoneyPersistenceException("Money must be canonical at scale " + scale
                    + " for " + canonicalMoney.currency().code());
        }
        final long minorUnits;
        try {
            minorUnits = canonicalMoney.amount().movePointRight(scale).longValueExact();
        } catch (ArithmeticException exception) {
            throw new MoneyPersistenceException("Money amount is outside signed int64 minor-unit range", exception);
        }
        return new MoneyPersistenceValue(minorUnits, canonicalMoney.currency().code(), scale,
                canonicalMoney.priceBasis().name(), writePolicy.version());
    }

    public MoneyPersistenceValue encodeNullable(Money money) {
        return money == null ? MoneyPersistenceValue.absent() : encode(money);
    }

    public Money decode(MoneyPersistenceValue persisted) {
        Objects.requireNonNull(persisted, "persisted value is required");
        if (persisted.isAbsent()) throw new MoneyPersistenceException("Cannot decode an absent Money value");

        Currency currency;
        PriceBasis priceBasis;
        try {
            currency = new Currency(persisted.currencyCode());
            priceBasis = PriceBasis.valueOf(persisted.priceBasis());
        } catch (IllegalArgumentException exception) {
            throw new MoneyPersistenceException("Invalid persisted Money metadata", exception);
        }
        CurrencyScalePolicy readPolicy = readablePolicies.get(persisted.scalePolicyVersion());
        if (readPolicy == null) {
            throw new MoneyPersistenceException("Unsupported persisted Money scale policy: "
                    + persisted.scalePolicyVersion());
        }
        if (priceBasis == PriceBasis.LEGACY_UNKNOWN || readPolicy.scaleFor(currency) != persisted.currencyScale()) {
            throw new MoneyPersistenceException("Persisted Money metadata does not match its scale policy");
        }
        return new Money(BigDecimal.valueOf(persisted.amountMinor(), persisted.currencyScale()), currency, priceBasis);
    }

    public Money decodeNullable(MoneyPersistenceValue persisted) {
        Objects.requireNonNull(persisted, "persisted value is required");
        return persisted.isAbsent() ? null : decode(persisted);
    }
}
