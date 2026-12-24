package ch.sghaier.mystocky.fiscal.currency;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Définition canonique et immuable d'une devise selon la norme ISO 4217 (S20.1).
 *
 * @param code Code alpha-3 ISO 4217 (ex: "TND", "EUR", "USD")
 * @param numericCode Code numérique ISO 4217 (ex: 788, 978, 840)
 * @param name Nom complet lisible (ex: "Dinar Tunisien")
 * @param symbol Symbole officiel (ex: "DT", "€", "$")
 * @param decimalDigits Nombre de chiffres après la virgule pour la représentation (ex: 3 pour TND, 2 pour EUR)
 * @param roundingIncrement Plus petit incrément indivisible de règlement (ex: 0.001 pour TND, 0.01 pour EUR)
 * @param active Disponibilité de la devise
 */
public record CurrencyDefinition(
        String code,
        int numericCode,
        String name,
        String symbol,
        int decimalDigits,
        BigDecimal roundingIncrement,
        boolean active
) {
    private static final Pattern ISO_ALPHA_3 = Pattern.compile("^[A-Z]{3}$");

    public CurrencyDefinition {
        Objects.requireNonNull(code, "Currency code must not be null");
        String trimmedCode = code.trim();
        if (!ISO_ALPHA_3.matcher(trimmedCode).matches()) {
            throw new IllegalArgumentException("Currency code must be a valid 3-letter uppercase ISO 4217 code: " + code);
        }
        code = trimmedCode;

        if (numericCode <= 0 || numericCode > 999) {
            throw new IllegalArgumentException("Numeric currency code must be between 1 and 999, got: " + numericCode);
        }

        Objects.requireNonNull(name, "Currency name must not be null");
        if (name.isBlank()) {
            throw new IllegalArgumentException("Currency name must not be blank");
        }
        name = name.trim();

        Objects.requireNonNull(symbol, "Currency symbol must not be null");
        if (symbol.isBlank()) {
            throw new IllegalArgumentException("Currency symbol must not be blank");
        }
        symbol = symbol.trim();

        if (decimalDigits < 0 || decimalDigits > 6) {
            throw new IllegalArgumentException("Decimal digits must be between 0 and 6, got: " + decimalDigits);
        }

        Objects.requireNonNull(roundingIncrement, "Rounding increment must not be null");
        if (roundingIncrement.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Rounding increment must be strictly positive, got: " + roundingIncrement);
        }
    }
}
