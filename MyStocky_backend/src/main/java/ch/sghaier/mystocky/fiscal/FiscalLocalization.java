package ch.sghaier.mystocky.fiscal;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public record FiscalLocalization(
        String countryCode,
        String countryName,
        LocalizationStatus status,
        String defaultCurrencyCode,
        int currencyDecimals,
        String currencySymbol,
        RoundingPolicy roundingPolicy,
        List<TaxProfile> taxProfiles
) {
    public FiscalLocalization {
        if (countryCode == null || countryCode.isBlank()) {
            throw new IllegalArgumentException("Country code cannot be null or blank");
        }
        if (taxProfiles == null) {
            taxProfiles = List.of();
        }
    }

    public Optional<TaxProfile> getActiveTaxProfile(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        return taxProfiles.stream()
                .filter(p -> p.isEffectiveAt(target))
                .findFirst();
    }

    public Optional<TaxProfile> getLatestTaxProfile() {
        if (taxProfiles.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(taxProfiles.get(taxProfiles.size() - 1));
    }
}
