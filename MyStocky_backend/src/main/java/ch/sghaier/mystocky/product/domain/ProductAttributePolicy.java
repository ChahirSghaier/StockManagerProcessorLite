package ch.sghaier.mystocky.product.domain;

import ch.sghaier.mystocky.utilities.UnitNormalizer;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class ProductAttributePolicy {
    private ProductAttributePolicy() {}

    public static void validateCompositeUpdate(
            Map<String, Object> attributes,
            Map<String, ?> stock,
            Map<String, Object> existingAttributes
    ) {
        if (attributes == null || attributes.isEmpty()) return;
        Map<?, ?> unitSystem = asMap(attributes.get("unitSystem"));
        Object rawRules = unitSystem == null ? null : unitSystem.get("rules");
        if (rawRules != null && !(rawRules instanceof List<?>)) {
            throw new IllegalArgumentException("attributs.unitSystem.rules doit etre une liste");
        }
        boolean hasRules = rawRules instanceof List<?> list && !list.isEmpty();
        if (hasRules) {
            String base = value(unitSystem.get("baseUnit"));
            if (base.isBlank()) throw new IllegalArgumentException("baseUnit obligatoire dans attributs.unitSystem");
            UnitHierarchy hierarchy = fromAttributes(attributes, new Unit(base));
            HierarchyRules.validate(hierarchy, new Packaging(hierarchyRelations(attributes)));
            if (stock != null && !stock.isEmpty() && !hasBaseUnitStock(stock, hierarchy.baseUnit().code())) {
                throw new IllegalArgumentException("Unites composees autorisees uniquement quand l'unite de stock est '"
                        + hierarchy.baseUnit().code() + "'");
            }
        }

        Map<?, ?> unitPricing = asMap(attributes.get("unitPricing"));
        if (unitPricing == null) unitPricing = asMap(attributes.get("unitPrices"));
        if (unitPricing != null && !unitPricing.isEmpty() && !hasRules && !hasRules(existingAttributes)) {
            throw new IllegalArgumentException("unitPricing exige un systeme d'unites composees (attributs.unitSystem)");
        }
    }

    public static UnitHierarchy fromAttributes(Map<String, Object> attributes, Unit fallbackBase) {
        Map<?, ?> unitSystem = attributes == null ? null : asMap(attributes.get("unitSystem"));
        String baseText = unitSystem == null ? "" : value(unitSystem.get("baseUnit"));
        Unit base = baseText.isBlank() ? fallbackBase : new Unit(baseText);
        if (base == null) base = new Unit("piece");
        return UnitHierarchy.from(base, new Packaging(hierarchyRelations(attributes)));
    }

    public static List<PackagingRelation> hierarchyRelations(Map<String, Object> attributes) {
        Map<?, ?> unitSystem = attributes == null ? null : asMap(attributes.get("unitSystem"));
        Object rawRules = unitSystem == null ? null : unitSystem.get("rules");
        if (rawRules == null) return List.of();
        if (!(rawRules instanceof List<?> list)) throw new IllegalArgumentException("attributs.unitSystem.rules doit etre une liste");
        List<PackagingRelation> relations = new ArrayList<>();
        for (Object raw : list) {
            if (!(raw instanceof Map<?, ?> rule)) throw new IllegalArgumentException("Regle de conversion invalide (structure)");
            String parent = value(rule.get("fromUnit"));
            String child = value(rule.get("toUnit"));
            Object rawFactor = rule.get("factor");
            if (parent.isBlank() || child.isBlank() || rawFactor == null) {
                throw new IllegalArgumentException("fromUnit, toUnit et factor obligatoires");
            }
            BigDecimal factor;
            try {
                factor = new BigDecimal(String.valueOf(rawFactor));
            } catch (NumberFormatException exception) {
                throw new IllegalArgumentException("factor invalide (format numerique attendu)");
            }
            relations.add(new PackagingRelation(new Unit(parent), new Unit(child), factor));
        }
        return relations;
    }

    public static Map<Unit, BigDecimal> configuredPrices(Map<String, Object> attributes, boolean sale) {
        Map<?, ?> root = attributes == null ? null : asMap(attributes.get("unitPricing"));
        if (root == null || root.isEmpty()) root = attributes == null ? null : asMap(attributes.get("unitPrices"));
        if (root == null) return Map.of();
        String[] keys = sale ? new String[]{"vente", "sale", "sales"} : new String[]{"achat", "purchase"};
        Map<Unit, BigDecimal> values = new LinkedHashMap<>();
        for (String key : keys) {
            Map<?, ?> prices = asMap(root.get(key));
            if (prices == null) continue;
            for (Map.Entry<?, ?> entry : prices.entrySet()) {
                if (entry.getKey() == null || entry.getValue() == null) continue;
                try {
                    values.put(new Unit(String.valueOf(entry.getKey())), new BigDecimal(String.valueOf(entry.getValue())));
                } catch (NumberFormatException ignored) {
                    throw new IllegalArgumentException("Tarif unitaire invalide pour '" + entry.getKey() + "'");
                }
            }
        }
        return values;
    }

    private static boolean hasRules(Map<String, Object> attributes) {
        Map<?, ?> system = attributes == null ? null : asMap(attributes.get("unitSystem"));
        return system != null && system.get("rules") instanceof List<?> rules && !rules.isEmpty();
    }

    private static boolean hasBaseUnitStock(Map<String, ?> stock, String baseUnit) {
        String normalizedBase = UnitNormalizer.normalize(baseUnit);
        return stock.keySet().stream()
                .map(key -> UnitNormalizer.normalize(String.valueOf(key)))
                .anyMatch(normalizedBase::equals);
    }

    private static String value(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }

    private static Map<?, ?> asMap(Object value) {
        return value instanceof Map<?, ?> map ? map : null;
    }
}
