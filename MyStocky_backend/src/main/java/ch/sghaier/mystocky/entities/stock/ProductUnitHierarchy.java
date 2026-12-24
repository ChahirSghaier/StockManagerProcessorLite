package ch.sghaier.mystocky.entities.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductUnitHierarchy {

    private String baseUnit;
    @Builder.Default
    private List<UnitConversionRule> rules = new ArrayList<>();
    @Builder.Default
    private Map<String, BigDecimal> salePrices = new LinkedHashMap<>();
    @Builder.Default
    private Map<String, BigDecimal> purchasePrices = new LinkedHashMap<>();

    public static ProductUnitHierarchy fromProductAttributes(Map<String, Object> attributs) {
        if (attributs == null || attributs.isEmpty()) {
            return ProductUnitHierarchy.builder().baseUnit("piece").build();
        }

        Map<?, ?> unitSystemMap = asMap(attributs.get("unitSystem"));
        String baseUnit = "piece";
        List<UnitConversionRule> rules = new ArrayList<>();

        if (unitSystemMap != null) {
            String parsedBase = normalizeUnit(unitSystemMap.get("baseUnit"));
            if (!parsedBase.isBlank()) {
                baseUnit = parsedBase;
            }
            Object rawRules = unitSystemMap.get("rules");
            if (rawRules instanceof List<?> list) {
                for (Object rawRule : list) {
                    if (!(rawRule instanceof Map<?, ?> mapRule)) {
                        continue;
                    }
                    String fromUnit = normalizeUnit(mapRule.get("fromUnit"));
                    String toUnit = normalizeUnit(mapRule.get("toUnit"));
                    BigDecimal factor = toPositiveBigDecimal(mapRule.get("factor"));
                    if (fromUnit.isBlank() || toUnit.isBlank() || fromUnit.equals(toUnit) || factor == null) {
                        continue;
                    }
                    rules.add(UnitConversionRule.builder()
                            .fromUnit(fromUnit)
                            .toUnit(toUnit)
                            .factor(factor)
                            .build());
                }
            }
        }

        Map<String, BigDecimal> salePrices = new LinkedHashMap<>();
        Map<String, BigDecimal> purchasePrices = new LinkedHashMap<>();
        Map<?, ?> unitPricingMap = firstNonNullMap(
                asMap(attributs.get("unitPricing")),
                asMap(attributs.get("unitPrices"))
        );
        if (unitPricingMap != null) {
            readPriceMap(unitPricingMap.get("vente"), salePrices);
            readPriceMap(unitPricingMap.get("sale"), salePrices);
            readPriceMap(unitPricingMap.get("sales"), salePrices);
            readPriceMap(unitPricingMap.get("achat"), purchasePrices);
            readPriceMap(unitPricingMap.get("purchase"), purchasePrices);
        }

        return ProductUnitHierarchy.builder()
                .baseUnit(baseUnit)
                .rules(rules)
                .salePrices(salePrices)
                .purchasePrices(purchasePrices)
                .build();
    }

    public Map<String, Object> toUnitSystemAttribute() {
        Map<String, Object> unitSystem = new LinkedHashMap<>();
        unitSystem.put("baseUnit", baseUnit != null ? baseUnit : "piece");
        List<Map<String, Object>> ruleMaps = new ArrayList<>();
        if (rules != null) {
            for (UnitConversionRule rule : rules) {
                if (rule == null || rule.getFromUnit() == null || rule.getToUnit() == null || rule.getFactor() == null) {
                    continue;
                }
                Map<String, Object> ruleMap = new LinkedHashMap<>();
                ruleMap.put("fromUnit", rule.getFromUnit());
                ruleMap.put("toUnit", rule.getToUnit());
                ruleMap.put("factor", rule.getFactor());
                ruleMaps.add(ruleMap);
            }
        }
        unitSystem.put("rules", ruleMaps);
        return unitSystem;
    }

    public Map<String, Object> toUnitPricingAttribute() {
        Map<String, Object> unitPricing = new LinkedHashMap<>();
        if (salePrices != null && !salePrices.isEmpty()) {
            unitPricing.put("vente", new LinkedHashMap<>(salePrices));
        }
        if (purchasePrices != null && !purchasePrices.isEmpty()) {
            unitPricing.put("achat", new LinkedHashMap<>(purchasePrices));
        }
        return unitPricing;
    }

    private static void readPriceMap(Object raw, Map<String, BigDecimal> target) {
        Map<?, ?> map = asMap(raw);
        if (map == null) {
            return;
        }
        for (Map.Entry<?, ?> entry : map.entrySet()) {
            String unit = normalizeUnit(entry.getKey());
            BigDecimal amount = toPositiveBigDecimal(entry.getValue());
            if (!unit.isBlank() && amount != null) {
                target.put(unit, amount);
            }
        }
    }

    private static Map<?, ?> firstNonNullMap(Map<?, ?> first, Map<?, ?> second) {
        if (first != null && !first.isEmpty()) {
            return first;
        }
        return second;
    }

    private static Map<?, ?> asMap(Object raw) {
        return raw instanceof Map<?, ?> map ? map : null;
    }

    private static BigDecimal toPositiveBigDecimal(Object rawValue) {
        if (rawValue == null) {
            return null;
        }
        try {
            BigDecimal value = new BigDecimal(String.valueOf(rawValue));
            if (value.compareTo(BigDecimal.ZERO) <= 0) {
                return null;
            }
            return value;
        } catch (Exception ex) {
            return null;
        }
    }

    private static String normalizeUnit(Object value) {
        if (value == null) {
            return "";
        }
        String raw = String.valueOf(value).trim();
        if (raw.isEmpty()) {
            return "";
        }
        return ch.sghaier.mystocky.utilities.UnitNormalizer.normalize(raw);
    }
}
