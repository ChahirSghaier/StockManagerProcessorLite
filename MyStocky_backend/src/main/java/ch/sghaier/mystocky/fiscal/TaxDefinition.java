package ch.sghaier.mystocky.fiscal;

import java.math.BigDecimal;
import java.time.LocalDate;

public record TaxDefinition(
        String code,
        String name,
        BigDecimal rate,
        TaxScope scope,
        boolean includedInPrice,
        boolean active,
        LocalDate effectiveFrom,
        LocalDate effectiveTo
) {
    public TaxDefinition {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Tax code cannot be null or blank");
        }
        if (rate == null) {
            throw new IllegalArgumentException("Tax rate cannot be null");
        }
        if (scope == null) {
            scope = TaxScope.BOTH;
        }
    }

    public boolean isApplicableAt(LocalDate date) {
        if (date == null) {
            return active;
        }
        if (effectiveFrom != null && date.isBefore(effectiveFrom)) {
            return false;
        }
        if (effectiveTo != null && date.isAfter(effectiveTo)) {
            return false;
        }
        return active;
    }
}
