package ch.sghaier.mystocky.entities.stock;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public record UnitGraph(String baseUnit, Map<String, UnitNode> nodes) {
    public UnitGraph {
        nodes = nodes != null ? Collections.unmodifiableMap(new LinkedHashMap<>(nodes)) : Map.of();
    }

    public BigDecimal factorToBase(String unit) {
        UnitNode node = nodes.get(unit);
        if (node == null) return BigDecimal.ONE;
        return node.resolveFactorToBase(this);
    }

    public List<String> sortedByFactor() {
        return nodes.keySet().stream()
                .sorted((a, b) -> factorToBase(b).compareTo(factorToBase(a)))
                .toList();
    }

    public boolean hasUnit(String unit) {
        return nodes.containsKey(unit);
    }

    public BigDecimal convert(BigDecimal quantity, String fromUnit, String toUnit) {
        if (quantity == null || fromUnit == null || toUnit == null) return BigDecimal.ZERO;
        BigDecimal fromFactor = factorToBase(fromUnit);
        BigDecimal toFactor = factorToBase(toUnit);
        if (fromFactor.compareTo(BigDecimal.ZERO) <= 0 || toFactor.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal inBase = quantity.multiply(fromFactor);
        return inBase.divide(toFactor, 10, java.math.RoundingMode.HALF_UP);
    }

    public BigDecimal toBase(BigDecimal quantity, String unit) {
        if (quantity == null) return BigDecimal.ZERO;
        BigDecimal factor = factorToBase(unit);
        return factor.compareTo(BigDecimal.ZERO) <= 0 ? BigDecimal.ZERO : quantity.multiply(factor);
    }

    public BigDecimal fromBase(BigDecimal baseQty, String unit) {
        if (baseQty == null) return BigDecimal.ZERO;
        BigDecimal factor = factorToBase(unit);
        if (factor == null || factor.compareTo(BigDecimal.ZERO) <= 0) return BigDecimal.ZERO;
        return baseQty.divide(factor, 10, java.math.RoundingMode.HALF_UP);
    }
}
