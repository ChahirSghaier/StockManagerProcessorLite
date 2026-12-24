package ch.sghaier.mystocky.fiscal;

import ch.sghaier.mystocky.fiscal.currency.CurrencyDefinition;
import ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class FiscalLocalizationRegistry {

    private final CurrencyRegistry currencyRegistry;
    private final Map<String, FiscalLocalization> registry = new ConcurrentHashMap<>();

    public FiscalLocalizationRegistry() {
        this(new CurrencyRegistry());
    }

    @Autowired
    public FiscalLocalizationRegistry(CurrencyRegistry currencyRegistry) {
        this.currencyRegistry = currencyRegistry != null ? currencyRegistry : new CurrencyRegistry();
        registerDefaultLocalizations();
    }

    public FiscalLocalization resolve(String countryCode) {
        if (countryCode == null || countryCode.isBlank()) {
            throw new FiscalLocalizationException("Le code pays fiscal est obligatoire.");
        }
        String normalized = countryCode.trim().toUpperCase(Locale.ROOT);
        FiscalLocalization loc = registry.get(normalized);
        if (loc == null) {
            throw new FiscalLocalizationException("Juridiction fiscale non supportée : " + normalized);
        }
        if (loc.status() != LocalizationStatus.ENABLED) {
            throw new FiscalLocalizationException("La juridiction fiscale " + normalized
                    + " (" + loc.countryName() + ") n'est pas encore activée en production.");
        }
        return loc;
    }

    public Optional<FiscalLocalization> find(String countryCode) {
        if (countryCode == null || countryCode.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(registry.get(countryCode.trim().toUpperCase(Locale.ROOT)));
    }

    public boolean isEnabled(String countryCode) {
        return find(countryCode)
                .map(l -> l.status() == LocalizationStatus.ENABLED)
                .orElse(false);
    }

    public List<FiscalLocalization> getAll() {
        return List.copyOf(registry.values());
    }

    public List<FiscalLocalization> getEnabled() {
        return registry.values().stream()
                .filter(l -> l.status() == LocalizationStatus.ENABLED)
                .toList();
    }

    public CurrencyDefinition resolveCurrency(FiscalLocalization localization) {
        if (localization == null) {
            throw new IllegalArgumentException("FiscalLocalization cannot be null");
        }
        return currencyRegistry.require(localization.defaultCurrencyCode());
    }

    public CurrencyDefinition resolveCurrency(String countryCode) {
        return resolveCurrency(resolve(countryCode));
    }

    private void registerDefaultLocalizations() {
        // --- 1. TUNISIE (TN) — ENABLED ---
        TaxDefinition tnVat19 = new TaxDefinition(
                "TVA_19",
                "TVA Normale 19%",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2018, 1, 1),
                null
        );
        TaxDefinition tnVat13 = new TaxDefinition(
                "TVA_13",
                "TVA Réduite 13%",
                new BigDecimal("0.130"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2018, 1, 1),
                null
        );
        TaxDefinition tnVat7 = new TaxDefinition(
                "TVA_7",
                "TVA Réduite 7%",
                new BigDecimal("0.070"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2018, 1, 1),
                null
        );
        TaxDefinition tnExo0 = new TaxDefinition(
                "EXO_0",
                "Exonéré 0%",
                BigDecimal.ZERO.setScale(3),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2018, 1, 1),
                null
        );

        TaxProfile tnProfile2026 = new TaxProfile(
                "TN_STANDARD",
                "TN",
                LocalDate.of(2018, 1, 1),
                null,
                "TVA_19",
                "TVA_19",
                List.of(tnVat19, tnVat13, tnVat7, tnExo0)
        );

        CurrencyDefinition tnd = currencyRegistry.require("TND");
        FiscalLocalization tn = new FiscalLocalization(
                "TN",
                "Tunisie",
                LocalizationStatus.ENABLED,
                tnd.code(),
                tnd.decimalDigits(),
                tnd.symbol(),
                RoundingPolicy.fromCurrency(tnd),
                List.of(tnProfile2026)
        );
        registry.put("TN", tn);

        // --- 2. FRANCE (FR) — PLANNED ---
        CurrencyDefinition eur = currencyRegistry.require("EUR");
        FiscalLocalization fr = new FiscalLocalization(
                "FR",
                "France",
                LocalizationStatus.PLANNED,
                eur.code(),
                eur.decimalDigits(),
                eur.symbol(),
                RoundingPolicy.fromCurrency(eur),
                List.of()
        );
        registry.put("FR", fr);

        // --- 3. ALGÉRIE (DZ) — PLANNED ---
        CurrencyDefinition dzd = currencyRegistry.require("DZD");
        FiscalLocalization dz = new FiscalLocalization(
                "DZ",
                "Algérie",
                LocalizationStatus.PLANNED,
                dzd.code(),
                dzd.decimalDigits(),
                dzd.symbol(),
                RoundingPolicy.fromCurrency(dzd),
                List.of()
        );
        registry.put("DZ", dz);

        // --- 4. MAROC (MA) — PLANNED ---
        CurrencyDefinition mad = currencyRegistry.require("MAD");
        FiscalLocalization ma = new FiscalLocalization(
                "MA",
                "Maroc",
                LocalizationStatus.PLANNED,
                mad.code(),
                mad.decimalDigits(),
                mad.symbol(),
                RoundingPolicy.fromCurrency(mad),
                List.of()
        );
        registry.put("MA", ma);
    }
}
