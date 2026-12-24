package ch.sghaier.mystocky.product.domain;

import ch.sghaier.mystocky.utilities.UnitNormalizer;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class ProductUnitConfigurationResolver {
    private ProductUnitConfigurationResolver() {}

    public record Configuration(Unit baseUnit, List<PackagingRelation> relations) {
        public Configuration {
            relations = List.copyOf(relations);
        }
    }

    public static Configuration resolve(
            Map<String, Object> attributes,
            String projectedBaseUnit,
            String legacyUnitSystem
    ) {
        Object rawUnitSystem = attributes == null ? null : attributes.get("unitSystem");
        if (rawUnitSystem != null && !(rawUnitSystem instanceof Map<?, ?>)) {
            throw invalid("attributs.unitSystem n'est pas un objet");
        }

        Map<?, ?> unitSystem = rawUnitSystem instanceof Map<?, ?> map ? map : null;
        String canonicalBase = unitSystem == null ? "" : unitValue(unitSystem.get("baseUnit"), "attributs.unitSystem.baseUnit");
        String projectedBase = unitValue(projectedBaseUnit, "products.base_unit");
        String legacyBase = unitValue(legacyUnitSystem, "products.unit_system");

        if (unitSystem != null && canonicalBase.isBlank()) {
            throw invalid("attributs.unitSystem.baseUnit est absent");
        }

        requireSameUnit(canonicalBase, projectedBase, "attributs.unitSystem.baseUnit", "products.base_unit");
        requireSameUnit(canonicalBase, legacyBase, "attributs.unitSystem.baseUnit", "products.unit_system");
        requireSameUnit(projectedBase, legacyBase, "products.base_unit", "products.unit_system");

        String resolvedBase = !canonicalBase.isBlank() ? canonicalBase : projectedBase;
        if (resolvedBase.isBlank()) {
            throw invalid("aucune unité canonique ou projection products.base_unit n'est définie");
        }

        List<PackagingRelation> relations;
        try {
            relations = ProductAttributePolicy.hierarchyRelations(attributes);
            validateRules(new Unit(resolvedBase), relations);
        } catch (IllegalArgumentException exception) {
            throw invalid("configuration de conversion invalide: " + exception.getMessage(), exception);
        }

        return new Configuration(new Unit(resolvedBase), relations);
    }

    private static void validateRules(Unit baseUnit, List<PackagingRelation> relations) {
        if (relations.isEmpty()) return;

        Map<String, BigDecimal> factorsToBase = new LinkedHashMap<>();
        factorsToBase.put(baseUnit.code(), BigDecimal.ONE);
        boolean changed = true;
        int iterations = 0;
        int maxIterations = Math.max(8, relations.size() * 6);
        while (changed && iterations++ < maxIterations) {
            changed = false;
            for (PackagingRelation relation : relations) {
                String from = relation.parent().code();
                String to = relation.child().code();
                BigDecimal factor = relation.factor();
                if (!relation.parent().isKnown() || !relation.child().isKnown()
                        || from.equals(to) || factor.compareTo(BigDecimal.ZERO) <= 0) {
                    throw new IllegalArgumentException("regle invalide: facteur positif et unites distinctes requis");
                }
                BigDecimal fromFactor = factorsToBase.get(from);
                BigDecimal toFactor = factorsToBase.get(to);
                if (fromFactor == null && toFactor != null) {
                    factorsToBase.put(from, toFactor.multiply(factor));
                    changed = true;
                }
                if (toFactor == null && fromFactor != null) {
                    factorsToBase.put(to, fromFactor.divide(factor, 16, RoundingMode.HALF_UP));
                    changed = true;
                }
            }
        }

        Set<String> unresolved = new LinkedHashSet<>();
        for (PackagingRelation relation : relations) {
            String from = relation.parent().code();
            String to = relation.child().code();
            if (!factorsToBase.containsKey(from)) unresolved.add(from);
            if (!factorsToBase.containsKey(to)) unresolved.add(to);
        }
        if (!unresolved.isEmpty()) {
            throw new IllegalArgumentException("unites sans chemin vers l'unite de base: " + unresolved);
        }

        BigDecimal tolerance = new BigDecimal("0.000001");
        for (PackagingRelation relation : relations) {
            BigDecimal fromFactor = factorsToBase.get(relation.parent().code());
            BigDecimal toFactor = factorsToBase.get(relation.child().code());
            if (fromFactor.subtract(toFactor.multiply(relation.factor())).abs().compareTo(tolerance) > 0) {
                throw new IllegalArgumentException("regles de conversion contradictoires pour '"
                        + relation.parent().code() + "'");
            }
        }
    }

    private static String unitValue(Object raw, String source) {
        if (raw == null) return "";
        if (!(raw instanceof String value)) {
            throw invalid(source + " doit être une chaîne");
        }
        String normalized = UnitNormalizer.normalize(value);
        return normalized == null ? "" : normalized;
    }

    private static void requireSameUnit(String first, String second, String firstSource, String secondSource) {
        if (!first.isBlank() && !second.isBlank() && !first.equals(second)) {
            throw invalid("contradiction entre " + firstSource + "='" + first
                    + "' et " + secondSource + "='" + second + "'");
        }
    }

    private static IllegalStateException invalid(String detail) {
        return new IllegalStateException("PRODUCT_UNIT_CONFIGURATION_INVALID: " + detail);
    }

    private static IllegalStateException invalid(String detail, Throwable cause) {
        return new IllegalStateException("PRODUCT_UNIT_CONFIGURATION_INVALID: " + detail, cause);
    }
}
