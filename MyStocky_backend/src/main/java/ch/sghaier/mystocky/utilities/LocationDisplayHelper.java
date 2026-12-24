package ch.sghaier.mystocky.utilities;

import ch.sghaier.mystocky.services.stock.LocationCodePolicy;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Helper de présentation pour les codes d'emplacement.
 * <p>
 * Ce composant appartient à la couche de présentation uniquement.
 * Il ne crée, ne modifie et ne valide aucune location.
 * Les services métier ne doivent pas en dépendre.
 */
public final class LocationDisplayHelper {

    public static final String MAGASIN = LocationCodePolicy.MAGASIN;

    private static final Pattern LOCATION_CODE_PATTERN = Pattern.compile(
            "\\b(?:ENTREPOT_[A-Z]|ENTREPOT[A-Z]|WAREHOUSE_[A-Z]|DEPOT_[A-Z]|DEPOT[A-Z]"
            + "|SHOP_SECONDARY|SHOP|STORE|BOUTIQUE|MAGASIN|DOMICILE|HOME|HOUSE)\\b",
            Pattern.CASE_INSENSITIVE);

    private LocationDisplayHelper() {}

    public static String toDisplayLabel(String raw) {
        if (raw == null) return "-";
        String code = raw.toUpperCase().trim();
        if (MAGASIN.equals(code)) return "Magasin";
        if ("RESERVE".equals(code)) return "Réserve";
        if ("VEHICULE".equals(code)) return "Véhicule";
        if ("DOMICILE".equals(code)) return "Domicile";
        return code;
    }

    public static String replaceCodesByLabels(String text) {
        if (text == null || text.isBlank()) return text;
        Matcher matcher = LOCATION_CODE_PATTERN.matcher(text);
        StringBuilder formatted = new StringBuilder();
        while (matcher.find()) {
            matcher.appendReplacement(formatted, Matcher.quoteReplacement(toDisplayLabel(matcher.group())));
        }
        matcher.appendTail(formatted);
        return formatted.toString();
    }

    /**
     * @deprecated Transformer silencieusement les codes est dangereux.
     *             À inliner dans chaque appelant lors du prochain refactoring.
     */
    @Deprecated
    public static String normalizeCode(String raw) {
        if (raw == null) return null;
        return raw.toUpperCase().trim();
    }

    // -- Constantes de compatibilité (supprimer après migration) --

    /** @deprecated Les localisations par défaut sont gérées dans LocationCodePolicy. */
    @Deprecated public static final String ENTREPOT_A = "ENTREPOT_A";
    /** @deprecated Utiliser MAGASIN directement. */
    @Deprecated public static final String DOMICILE = "DOMICILE";

    /**
     * @deprecated Ne fait rien (copie superficielle). À supprimer.
     */
    @Deprecated
    public static Map<String, java.math.BigDecimal> normalizeDistribution(Map<String, java.math.BigDecimal> raw) {
        return raw == null ? new java.util.LinkedHashMap<>() : new java.util.LinkedHashMap<>(raw);
    }
}
