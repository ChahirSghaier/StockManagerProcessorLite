package ch.sghaier.mystocky.pricing.domain.tax;

import ch.sghaier.mystocky.fiscal.TaxScope;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;

/**
 * Snapshot immuable d'une taxe d'achat résolue avec autorité.
 */
public record ResolvedPurchaseTax(
        String taxCode,
        BigDecimal rate,
        TaxScope scope,
        String profileId,
        LocalDate effectiveFrom,
        LocalDate effectiveTo
) {
    public ResolvedPurchaseTax {
        Objects.requireNonNull(taxCode, "taxCode is required");
        Objects.requireNonNull(rate, "rate is required");
        Objects.requireNonNull(scope, "scope is required");
        Objects.requireNonNull(profileId, "profileId is required");
    }
}
