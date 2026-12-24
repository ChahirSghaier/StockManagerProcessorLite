package ch.sghaier.mystocky.fiscal;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public record TaxProfile(
        String id,
        String countryCode,
        LocalDate effectiveFrom,
        LocalDate effectiveTo,
        String defaultSalesTaxCode,
        String defaultPurchaseTaxCode,
        List<TaxDefinition> taxes
) {
    public TaxProfile {
        if (taxes == null) {
            taxes = List.of();
        }
    }

    public boolean isEffectiveAt(LocalDate date) {
        if (date == null) {
            return true;
        }
        if (effectiveFrom != null && date.isBefore(effectiveFrom)) {
            return false;
        }
        if (effectiveTo != null && date.isAfter(effectiveTo)) {
            return false;
        }
        return true;
    }

    public Optional<TaxDefinition> findTaxByCode(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        return taxes.stream()
                .filter(t -> code.equalsIgnoreCase(t.code()))
                .findFirst();
    }

    public Optional<TaxDefinition> getDefaultSalesTax() {
        return findTaxByCode(defaultSalesTaxCode);
    }

    public Optional<TaxDefinition> getDefaultPurchaseTax() {
        return findTaxByCode(defaultPurchaseTaxCode);
    }
}
