package ch.sghaier.mystocky.pricing.domain;

import java.util.Map;
import java.util.Objects;

/** Immutable currency-scale snapshot. A scale change requires a new policy version. */
public final class CurrencyScalePolicy {
    public static final String V1 = "money-scale-v1";

    private static final CurrencyScalePolicy VERSION_1 = new CurrencyScalePolicy(V1, Map.ofEntries(
            Map.entry("TND", 3),
            Map.entry("EUR", 2),
            Map.entry("USD", 2),
            Map.entry("GBP", 2),
            Map.entry("CHF", 2),
            Map.entry("CAD", 2),
            Map.entry("MAD", 2),
            Map.entry("DZD", 2),
            Map.entry("LYD", 3),
            Map.entry("KWD", 3),
            Map.entry("EGP", 2),
            Map.entry("SAR", 2),
            Map.entry("AED", 2),
            Map.entry("QAR", 2),
            Map.entry("XOF", 0),
            Map.entry("XAF", 0),
            Map.entry("NGN", 2),
            Map.entry("ZAR", 2),
            Map.entry("MRU", 2)
    ));

    private final String version;
    private final Map<String, Integer> scales;

    private CurrencyScalePolicy(String version, Map<String, Integer> scales) {
        this.version = Objects.requireNonNull(version, "version is required");
        this.scales = Map.copyOf(scales);
        if (version.isBlank() || this.scales.isEmpty()) {
            throw new IllegalArgumentException("A versioned currency scale policy must not be empty");
        }
        this.scales.forEach((code, scale) -> {
            new Currency(code);
            if (Currency.UNKNOWN_CODE.equals(code) || scale == null || scale < 0 || scale > 6) {
                throw new IllegalArgumentException("Invalid currency scale entry: " + code + "=" + scale);
            }
        });
    }

    public static CurrencyScalePolicy v1() {
        return VERSION_1;
    }

    public String version() {
        return version;
    }

    public int scaleFor(Currency currency) {
        Objects.requireNonNull(currency, "currency is required");
        Integer scale = scales.get(currency.code());
        if (scale == null) {
            throw new IllegalArgumentException("Currency is not supported by " + version + ": " + currency.code());
        }
        return scale;
    }

    public Map<String, Integer> scales() {
        return scales;
    }
}
