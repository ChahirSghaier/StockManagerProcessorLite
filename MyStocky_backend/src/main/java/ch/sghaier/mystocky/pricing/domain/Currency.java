package ch.sghaier.mystocky.pricing.domain;

import java.util.Locale;

public record Currency(String code) {
    public static final String UNKNOWN_CODE = "XXX";

    public Currency {
        if (code == null || !code.trim().matches("[A-Za-z]{3}")) {
            throw new IllegalArgumentException("Currency must be an ISO-4217 code");
        }
        code = code.trim().toUpperCase(Locale.ROOT);
        try {
            java.util.Currency.getInstance(code);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Unsupported ISO-4217 currency: " + code, exception);
        }
    }

    public static Currency unknown() {
        return new Currency(UNKNOWN_CODE);
    }

    public static Currency fromLegacy(String code) {
        if (code == null || code.isBlank()) return unknown();
        try {
            return new Currency(code);
        } catch (IllegalArgumentException exception) {
            return unknown();
        }
    }
}
