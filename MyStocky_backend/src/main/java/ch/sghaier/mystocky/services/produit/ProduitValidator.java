package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.UnitConversionRule;
import ch.sghaier.mystocky.product.domain.HierarchyRules;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class ProduitValidator {

    public void validateCompositeUnitSystemRules(
            Map<String, Object> attributs,
            Map<String, ?> stock,
            Map<String, Object> existingAttributs
    ) {
        if (attributs == null || attributs.isEmpty()) {
            return;
        }

        Map<?, ?> unitSystemMap = asMap(attributs.get("unitSystem"));
        Object rawRules = unitSystemMap != null ? unitSystemMap.get("rules") : null;
        if (rawRules != null && !(rawRules instanceof List<?>)) {
            throw new IllegalArgumentException("attributs.unitSystem.rules doit etre une liste");
        }
        boolean hasRules = rawRules instanceof List<?> list && !list.isEmpty();

        if (hasRules) {
            Object baseUnitRaw = unitSystemMap.get("baseUnit");
            String baseUnit = baseUnitRaw != null ? UnitNormalizer.normalize(String.valueOf(baseUnitRaw)) : "";
            if (baseUnit.isBlank()) {
                throw new IllegalArgumentException("baseUnit obligatoire dans attributs.unitSystem");
            }

            validateUnitSystem(baseUnit, parseRules(rawRules));

            if (stock != null && !stock.isEmpty() && !hasBaseUnitStock(stock, baseUnit)) {
                throw new IllegalArgumentException(
                        "Unites composees autorisees uniquement quand l'unite de stock est '" + baseUnit + "'"
                );
            }
        }

        validateUnitPricingRules(attributs, existingAttributs, hasRules);
    }

    public void validateUnitSystem(String baseUnit, List<UnitConversionRule> rules) {
        Unit base = new Unit(baseUnit);
        List<PackagingRelation> relations = (rules == null ? List.<UnitConversionRule>of() : rules).stream()
                .map(rule -> {
                    if (rule == null || rule.getFactor() == null) {
                        throw new IllegalArgumentException("factor obligatoire pour chaque regle de conversion");
                    }
                    return new PackagingRelation(new Unit(rule.getFromUnit()), new Unit(rule.getToUnit()), rule.getFactor());
                })
                .toList();
        Packaging packaging = new Packaging(relations);
        HierarchyRules.validate(UnitHierarchy.from(base, packaging), packaging);
    }

    private List<UnitConversionRule> parseRules(Object rawRules) {
        List<UnitConversionRule> rules = new ArrayList<>();
        if (!(rawRules instanceof List<?> list)) {
            return rules;
        }
        for (Object rawRule : list) {
            if (!(rawRule instanceof Map<?, ?> mapRule)) {
                throw new IllegalArgumentException("Regle de conversion invalide (structure)");
            }
            Object fromRaw = mapRule.get("fromUnit");
            Object toRaw = mapRule.get("toUnit");
            Object factorRaw = mapRule.get("factor");
            if (factorRaw == null) {
                throw new IllegalArgumentException("factor obligatoire pour chaque regle de conversion");
            }
            BigDecimal factor = null;
            if (factorRaw != null) {
                try {
                    factor = new BigDecimal(String.valueOf(factorRaw));
                } catch (NumberFormatException ex) {
                    throw new IllegalArgumentException("factor invalide (format numerique attendu)");
                }
            }
            rules.add(UnitConversionRule.builder()
                    .fromUnit(fromRaw != null ? UnitNormalizer.normalize(String.valueOf(fromRaw)) : "")
                    .toUnit(toRaw != null ? UnitNormalizer.normalize(String.valueOf(toRaw)) : "")
                    .factor(factor)
                    .build());
        }
        return rules;
    }

    private void validateUnitPricingRules(
            Map<String, Object> attributs,
            Map<String, Object> existingAttributs,
            boolean hasRules
    ) {
        Map<?, ?> unitPricingMap = asMap(attributs.get("unitPricing"));
        if (unitPricingMap == null) {
            unitPricingMap = asMap(attributs.get("unitPrices"));
        }
        if (unitPricingMap == null || unitPricingMap.isEmpty()) {
            return;
        }

        boolean existingHasRules = existingAttributesHaveRules(existingAttributs);
        if (!hasRules && !existingHasRules) {
            throw new IllegalArgumentException("unitPricing exige un systeme d'unites composees (attributs.unitSystem)");
        }
    }

    private boolean hasBaseUnitStock(Map<String, ?> stockMap, String baseUnit) {
        if (stockMap == null || stockMap.isEmpty() || baseUnit == null || baseUnit.isBlank()) {
            return false;
        }
        return stockMap.keySet().stream()
                .map(k -> UnitNormalizer.normalize(String.valueOf(k)))
                .anyMatch(baseUnit::equals);
    }

    private boolean existingAttributesHaveRules(Map<String, Object> existingAttributs) {
        if (existingAttributs == null) {
            return false;
        }

        Map<?, ?> unitSystemMap = asMap(existingAttributs.get("unitSystem"));
        if (unitSystemMap == null) {
            return false;
        }
        Object rawRules = unitSystemMap.get("rules");
        return rawRules instanceof List<?> list && !list.isEmpty();
    }

    private Map<?, ?> asMap(Object rawValue) {
        if (rawValue instanceof Map<?, ?> mapValue) {
            return mapValue;
        }
        return null;
    }
}
