package ch.sghaier.mystocky.fiscal.currency;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Registre canonique et autoritatif des devises supportées par MyStocky (S20.1).
 * Source unique de vérité pour les métadonnées monétaires (ISO 4217, décimales, symboles, incréments).
 */
@Component
public class CurrencyRegistry {

    private final Map<String, CurrencyDefinition> registry;

    public CurrencyRegistry() {
        Map<String, CurrencyDefinition> map = new LinkedHashMap<>();

        // Devise de référence nationale (TN)
        register(map, new CurrencyDefinition("TND", 788, "Dinar Tunisien", "DT", 3, new BigDecimal("0.001"), true));

        // Devises internationales majeures
        register(map, new CurrencyDefinition("EUR", 978, "Euro", "€", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("USD", 840, "US Dollar", "$", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("GBP", 826, "Livre Sterling", "£", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("CHF", 756, "Franc Suisse", "CHF", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("CAD", 124, "Dollar Canadien", "CA$", 2, new BigDecimal("0.01"), true));

        // Devises régionales & partenaires commerciaux
        register(map, new CurrencyDefinition("MAD", 504, "Dirham Marocain", "DH", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("DZD", 12, "Dinar Algérien", "DA", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("LYD", 434, "Dinar Libyen", "LD", 3, new BigDecimal("0.001"), true));
        register(map, new CurrencyDefinition("KWD", 414, "Dinar Koweïtien", "KD", 3, new BigDecimal("0.001"), true));
        register(map, new CurrencyDefinition("EGP", 818, "Livre Égyptienne", "E£", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("SAR", 682, "Riyal Saoudien", "SR", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("AED", 784, "Dirham des EAU", "AED", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("QAR", 634, "Riyal Qatari", "QR", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("XOF", 952, "Franc CFA (BCEAO)", "CFA", 0, BigDecimal.ONE, true));
        register(map, new CurrencyDefinition("XAF", 950, "Franc CFA (BEAC)", "FCFA", 0, BigDecimal.ONE, true));
        register(map, new CurrencyDefinition("NGN", 566, "Naira", "₦", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("ZAR", 710, "Rand", "R", 2, new BigDecimal("0.01"), true));
        register(map, new CurrencyDefinition("MRU", 929, "Ouguiya", "UM", 2, new BigDecimal("0.01"), true));

        this.registry = Collections.unmodifiableMap(map);
    }

    private void register(Map<String, CurrencyDefinition> map, CurrencyDefinition definition) {
        map.put(definition.code().toUpperCase(), definition);
    }

    /**
     * Recherche une devise par son code ISO alpha-3.
     */
    public Optional<CurrencyDefinition> find(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(registry.get(code.trim().toUpperCase()));
    }

    /**
     * Retourne la devise demandée ou lève {@link CurrencyNotFoundException} si elle est inconnue.
     */
    public CurrencyDefinition require(String code) {
        return find(code).orElseThrow(() -> new CurrencyNotFoundException(code));
    }

    /**
     * Indique si une devise est supportée et active.
     */
    public boolean isSupported(String code) {
        return find(code).map(CurrencyDefinition::active).orElse(false);
    }

    /**
     * Retourne la liste de toutes les devises actives enregistrées.
     */
    public List<CurrencyDefinition> getAllActive() {
        return registry.values().stream()
                .filter(CurrencyDefinition::active)
                .toList();
    }
}
