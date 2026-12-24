package ch.sghaier.mystocky.product.domain;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.utilities.UnitNormalizer;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class HierarchyRules {
    private HierarchyRules() {}

    public static void validate(UnitHierarchy hierarchy, Packaging packaging) {
        Unit base = hierarchy.baseUnit();
        String normalizedBase = UnitNormalizer.normalize(base.code());
        List<PackagingRelation> relations = packaging.relations();
        if (normalizedBase.isBlank()) throw new IllegalArgumentException("baseUnit obligatoire");
        if (relations.isEmpty()) return;
        if (!base.isKnown()) throw new IllegalArgumentException("Unite de base inconnue: '" + normalizedBase + "'");

        Set<String> seenPairs = new HashSet<>();
        Map<String, List<String>> parents = new LinkedHashMap<>();
        Map<String, String> directTarget = new LinkedHashMap<>();
        for (PackagingRelation relation : relations) {
            String parent = UnitNormalizer.normalize(relation.parent().code());
            String child = UnitNormalizer.normalize(relation.child().code());
            if (parent.isBlank() || child.isBlank() || parent.equals(child)) {
                throw new IllegalArgumentException("Regle de conversion invalide: " + parent + " -> " + child);
            }
            if (!relation.parent().isKnown()) throw new IllegalArgumentException("Unite inconnue: '" + parent + "'");
            if (!relation.child().isKnown()) throw new IllegalArgumentException("Unite inconnue: '" + child + "'");
            validateFamilyAndDirection(parent, child);

            BigDecimal factor = relation.factor();
            if (factor.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Factor doit etre positif pour " + parent);
            }
            if (factor.stripTrailingZeros().scale() > 0) {
                throw new IllegalArgumentException("Factor doit etre un entier strictement positif pour " + parent + " -> " + child);
            }
            if (!seenPairs.add(parent + "->" + child)) {
                throw new IllegalArgumentException("Regle en double: " + parent + " -> " + child);
            }
            parents.computeIfAbsent(child, ignored -> new ArrayList<>()).add(parent);
            directTarget.put(parent, child);
        }

        Map<String, Integer> state = new LinkedHashMap<>();
        for (String unit : parents.keySet()) {
            if (hasCycle(unit, parents, state)) {
                throw new IllegalArgumentException("Cycle de conversion detecte dans la hierarchie d'unites");
            }
        }

        for (String unit : directTarget.keySet()) {
            String current = unit;
            Set<String> visited = new HashSet<>();
            while (current != null && !current.equals(normalizedBase) && visited.add(current)) {
                current = directTarget.get(current);
            }
            if (!normalizedBase.equals(current)) {
                throw new IllegalArgumentException("L'unite '" + unit + "' n'a aucun chemin de conversion valide vers l'unite de base '" + normalizedBase + "'");
            }
        }
        validateGraphConsistency(normalizedBase, relations);
    }

    private static void validateFamilyAndDirection(String parent, String child) {
        UnitCode parentCode = UnitCode.fromAlias(parent);
        UnitCode childCode = UnitCode.fromAlias(child);
        int parentTier = tier(parentCode);
        int childTier = tier(childCode);
        if (parentTier <= 0 || childTier <= 0) return;
        boolean sameFamily = (isCount(parentCode) && isCount(childCode))
                || (isWeight(parentCode) && isWeight(childCode))
                || (isVolume(parentCode) && isVolume(childCode));
        if (!sameFamily) {
            throw new IllegalArgumentException("Conversion incompatible entre familles d'unites: " + parent + " et " + child);
        }
        if (parentTier <= childTier) {
            throw new IllegalArgumentException("Hierarchie d'emballage inversee: " + parent + " -> " + child);
        }
    }

    private static void validateGraphConsistency(String base, List<PackagingRelation> relations) {
        Map<String, BigDecimal> factorToBase = new LinkedHashMap<>();
        factorToBase.put(base, BigDecimal.ONE);
        boolean changed = true;
        int guard = 0;
        int maxIterations = Math.max(8, relations.size() * 6);
        while (changed && guard < maxIterations) {
            changed = false;
            guard++;
            for (PackagingRelation relation : relations) {
                String parent = UnitNormalizer.normalize(relation.parent().code());
                String child = UnitNormalizer.normalize(relation.child().code());
                BigDecimal factor = relation.factor();
                BigDecimal parentToBase = factorToBase.get(parent);
                BigDecimal childToBase = factorToBase.get(child);
                if (parentToBase == null && childToBase != null) {
                    factorToBase.put(parent, childToBase.multiply(factor));
                    changed = true;
                }
                if (childToBase == null && parentToBase != null) {
                    factorToBase.put(child, parentToBase.divide(factor, 16, RoundingMode.HALF_UP));
                    changed = true;
                }
            }
        }
        BigDecimal tolerance = new BigDecimal("0.000001");
        for (PackagingRelation relation : relations) {
            BigDecimal parentToBase = factorToBase.get(UnitNormalizer.normalize(relation.parent().code()));
            BigDecimal childToBase = factorToBase.get(UnitNormalizer.normalize(relation.child().code()));
            if (parentToBase != null && childToBase != null
                    && parentToBase.subtract(childToBase.multiply(relation.factor())).abs().compareTo(tolerance) > 0) {
                throw new IllegalArgumentException("Regles de conversion contradictoires pour '" + relation.parent().code()
                        + "': chemins multiples produisent des facteurs differents");
            }
        }
    }

    private static boolean hasCycle(String unit, Map<String, List<String>> parents, Map<String, Integer> state) {
        int current = state.getOrDefault(unit, 0);
        if (current == 1) return true;
        if (current == 2) return false;
        state.put(unit, 1);
        for (String parent : parents.getOrDefault(unit, List.of())) {
            if (hasCycle(parent, parents, state)) return true;
        }
        state.put(unit, 2);
        return false;
    }

    private static int tier(UnitCode unit) {
        if (unit == null) return 0;
        return switch (unit) {
            case PALETTE, KILOGRAM, LITRE -> 40;
            case CARTON, GRAM, MILLILITRE -> 30;
            case PACKET, PACK, MILLIGRAM -> 20;
            case PIECE -> 10;
            default -> 0;
        };
    }

    private static boolean isCount(UnitCode unit) {
        return Set.of(UnitCode.PALETTE, UnitCode.CARTON, UnitCode.PACKET, UnitCode.PACK, UnitCode.PIECE).contains(unit);
    }

    private static boolean isWeight(UnitCode unit) {
        return Set.of(UnitCode.KILOGRAM, UnitCode.GRAM, UnitCode.MILLIGRAM).contains(unit);
    }

    private static boolean isVolume(UnitCode unit) {
        return Set.of(UnitCode.LITRE, UnitCode.MILLILITRE).contains(unit);
    }
}
