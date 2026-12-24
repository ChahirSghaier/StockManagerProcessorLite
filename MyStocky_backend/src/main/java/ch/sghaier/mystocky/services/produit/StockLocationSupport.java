package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Centralise les regles de repartition physique du stock par emplacement.
 * Le service stock orchestre; ce helper garde les mutations emplacement lisibles et testables.
 */
public final class StockLocationSupport {

    private StockLocationSupport() {
    }

    /**
     * Pont vers la resolution canonique (E5) : alimente par DefaultLocationResolver
     * a chaque resolution, jamais lu comme une constante legacy. Le repli est le code
     * canonique MAGASIN (jamais ENTREPOT_A).
     */
    private static volatile String defaultFallback;

    public static void setDefaultFallback(String code) {
        defaultFallback = code;
    }

    public static String getDefaultFallback() {
        String current = defaultFallback;
        return current != null && !current.isBlank() ? current : ch.sghaier.mystocky.services.stock.LocationCodePolicy.MAGASIN;
    }

    public static String resolveLocationForDelta(StockInfo stock, String requestedLocation, BigDecimal delta) {
        String location = normalizeLocationCode(requestedLocation);
        Map<String, BigDecimal> map = ensureLocationDistribution(stock, location);

        if (location != null) {
            return location;
        }

        if (delta.compareTo(BigDecimal.ZERO) >= 0) {
            return choosePrimaryLocation(stock, stock.getLocalisation());
        }

        var positiveLocations = map.entrySet().stream()
                .filter(e -> safe(e.getValue()).compareTo(BigDecimal.ZERO) > 0)
                .map(Map.Entry::getKey)
                .toList();

        if (positiveLocations.isEmpty()) {
            return choosePrimaryLocation(stock, stock.getLocalisation());
        }

        if (positiveLocations.size() > 1) {
            throw new IllegalArgumentException("Localisation source obligatoire quand plusieurs localisations existent pour l'unite " + stock.getUnite());
        }

        return positiveLocations.get(0);
    }

    public static void addToLocation(StockInfo stock, String location, BigDecimal quantity) {
        if (quantity.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        String resolvedLocation = firstNonBlankLocation(location, stock.getLocalisation(), getDefaultFallback());
        Map<String, BigDecimal> map = ensureLocationDistribution(stock, resolvedLocation);
        BigDecimal current = safe(map.get(resolvedLocation));

        map.put(resolvedLocation, current.add(quantity));
        refreshTotalAndPrimaryLocation(stock, resolvedLocation);
    }

    public static void consumeFromLocation(StockInfo stock, String location, BigDecimal quantity) {
        if (quantity.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        String resolvedLocation = firstNonBlankLocation(location, stock.getLocalisation(), getDefaultFallback());
        Map<String, BigDecimal> map = ensureLocationDistribution(stock, resolvedLocation);

        BigDecimal current = safe(map.get(resolvedLocation));
        if (current.compareTo(quantity) < 0) {
            throw new IllegalStateException(
                    "Stock insuffisant dans la localisation " + resolvedLocation
                            + " pour l'unite " + stock.getUnite()
                            + " (disponible=" + current + ", demande=" + quantity + ")"
            );
        }

        BigDecimal updated = current.subtract(quantity);
        if (updated.compareTo(BigDecimal.ZERO) == 0) {
            map.remove(resolvedLocation);
        } else {
            map.put(resolvedLocation, updated);
        }

        refreshTotalAndPrimaryLocation(stock, resolvedLocation);
    }

    public static BigDecimal resolveTransferQuantity(StockInfo stock, AdjustStockRequest request, String sourceLocation) {
        if (request.getQuantiteTransfert() != null && request.getQuantiteTransfert().compareTo(BigDecimal.ZERO) > 0) {
            return request.getQuantiteTransfert();
        }

        if (request.getQuantiteDelta() != null && request.getQuantiteDelta().compareTo(BigDecimal.ZERO) != 0) {
            return request.getQuantiteDelta().abs();
        }

        Map<String, BigDecimal> map = ensureLocationDistribution(stock, sourceLocation);
        BigDecimal fullSourceQty = safe(map.get(sourceLocation));
        if (fullSourceQty.compareTo(BigDecimal.ZERO) > 0) {
            return fullSourceQty;
        }

        BigDecimal total = safe(stock.getQuantiteActuelle());
        if (total.compareTo(BigDecimal.ZERO) > 0) {
            return total;
        }

        throw new IllegalArgumentException("Impossible de determiner la quantite a transferer");
    }

    public static String resolveTransferSource(StockInfo stock, String requestedSource, String destination) {
        String source = normalizeLocationCode(requestedSource);
        if (source != null) {
            return source;
        }

        String preferred = normalizeLocationCode(stock.getLocalisation());
        Map<String, BigDecimal> map = ensureLocationDistribution(stock, preferred);

        if (preferred != null && safe(map.get(preferred)).compareTo(BigDecimal.ZERO) > 0) {
            return preferred;
        }

        for (Map.Entry<String, BigDecimal> entry : map.entrySet()) {
            if (!entry.getKey().equals(destination) && safe(entry.getValue()).compareTo(BigDecimal.ZERO) > 0) {
                return entry.getKey();
            }
        }

        throw new IllegalArgumentException("Localisation source introuvable pour ce transfert");
    }

    public static Map<String, BigDecimal> ensureLocationDistribution(StockInfo stock, String preferredLocation) {
        Map<String, BigDecimal> cleaned = LocationDisplayHelper.normalizeDistribution(stock.getQuantitesParLocalisation());
        String normalizedPreferred = firstNonBlankLocation(preferredLocation, stock.getLocalisation(), getDefaultFallback());

        if (cleaned.isEmpty()) {
            BigDecimal total = safe(stock.getQuantiteActuelle());
            if (total.compareTo(BigDecimal.ZERO) > 0) {
                cleaned.put(normalizedPreferred, total);
            }
        }

        stock.setQuantitesParLocalisation(cleaned);
        refreshTotalAndPrimaryLocation(stock, normalizedPreferred);

        return cleaned;
    }

    public static void refreshTotalAndPrimaryLocation(StockInfo stock, String preferredLocation) {
        BigDecimal total = BigDecimal.ZERO;
        Map<String, BigDecimal> map = stock.getQuantitesParLocalisation();
        if (map != null) {
            for (BigDecimal qty : map.values()) {
                total = total.add(safe(qty));
            }
        }

        stock.setQuantiteActuelle(total);
        stock.setLocalisation(choosePrimaryLocation(stock, preferredLocation));
    }

    public static String choosePrimaryLocation(StockInfo stock, String preferredLocation) {
        Map<String, BigDecimal> map = stock.getQuantitesParLocalisation();
        String preferred = normalizeLocationCode(preferredLocation);

        if (preferred != null && map != null && safe(map.get(preferred)).compareTo(BigDecimal.ZERO) > 0) {
            return preferred;
        }

        String current = normalizeLocationCode(stock.getLocalisation());
        if (current != null && map != null && safe(map.get(current)).compareTo(BigDecimal.ZERO) > 0) {
            return current;
        }

        if (map != null) {
            for (Map.Entry<String, BigDecimal> entry : map.entrySet()) {
                if (safe(entry.getValue()).compareTo(BigDecimal.ZERO) > 0) {
                    return entry.getKey();
                }
            }
        }

        return firstNonBlankLocation(preferred, current, getDefaultFallback());
    }

    public static BigDecimal safe(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    public static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static String firstNonBlank(String... values) {
        if (values == null) {
            return null;
        }
        for (String value : values) {
            String trimmed = trimToNull(value);
            if (trimmed != null) {
                return trimmed;
            }
        }
        return null;
    }

    public static String firstNonBlankLocation(String... values) {
        if (values == null) {
            return null;
        }
        for (String value : values) {
            String normalized = normalizeLocationCode(value);
            if (normalized != null) {
                return normalized;
            }
        }
        return null;
    }

    public static String normalizeLocationCode(String location) {
        return LocationDisplayHelper.normalizeCode(location);
    }

    public static boolean isBlank(String value) {
        return trimToNull(value) == null;
    }
}
