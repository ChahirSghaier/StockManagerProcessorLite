package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;

record MoneyPersistenceColumns(
        Long amountMinor,
        String currencyCode,
        Integer currencyScale,
        String priceBasis,
        String scalePolicyVersion
) {
    static MoneyPersistenceColumns from(MoneyPersistenceValue value) {
        return new MoneyPersistenceColumns(value.amountMinor(), value.currencyCode(), value.currencyScale(),
                value.priceBasis(), value.scalePolicyVersion());
    }

    MoneyPersistenceValue toValue() {
        return new MoneyPersistenceValue(amountMinor, currencyCode, currencyScale, priceBasis, scalePolicyVersion);
    }
}
