package ch.sghaier.mystocky.pricing.domain;

import java.math.BigDecimal;
import java.util.Objects;

public record Money(BigDecimal amount, Currency currency, PriceBasis priceBasis) {
    public Money {
        Objects.requireNonNull(amount, "amount is required");
        Objects.requireNonNull(currency, "currency is required");
        Objects.requireNonNull(priceBasis, "priceBasis is required");
    }
}
