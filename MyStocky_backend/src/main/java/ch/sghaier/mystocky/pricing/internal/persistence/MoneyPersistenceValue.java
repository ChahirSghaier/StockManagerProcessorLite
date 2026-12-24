package ch.sghaier.mystocky.pricing.internal.persistence;

/** Adapter-side snapshot; null fields represent absence, never a configured zero. */
public record MoneyPersistenceValue(
        Long amountMinor,
        String currencyCode,
        Integer currencyScale,
        String priceBasis,
        String scalePolicyVersion
) {
    public MoneyPersistenceValue {
        boolean allAbsent = amountMinor == null && currencyCode == null && currencyScale == null
                && priceBasis == null && scalePolicyVersion == null;
        boolean allPresent = amountMinor != null && currencyCode != null && currencyScale != null
                && priceBasis != null && scalePolicyVersion != null;
        if (!allAbsent && !allPresent) {
            throw new IllegalArgumentException("Money persistence metadata must be all absent or all present");
        }
        if (allPresent && (currencyCode.isBlank() || priceBasis.isBlank() || scalePolicyVersion.isBlank()
                || currencyScale < 0 || currencyScale > 6)) {
            throw new IllegalArgumentException("Invalid Money persistence metadata");
        }
    }

    public static MoneyPersistenceValue absent() {
        return new MoneyPersistenceValue(null, null, null, null, null);
    }

    public boolean isAbsent() {
        return amountMinor == null;
    }
}
