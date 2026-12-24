package ch.sghaier.mystocky.entities.stock;

import java.math.BigDecimal;

public record UnitNode(String unit, BigDecimal factorToParent, String parent) {
    public BigDecimal resolveFactorToBase(UnitGraph graph) {
        BigDecimal factor = BigDecimal.ONE;
        String current = unit;
        while (current != null && !current.equals(graph.baseUnit())) {
            UnitNode node = graph.nodes().get(current);
            if (node == null || node.factorToParent() == null) break;
            factor = factor.multiply(node.factorToParent());
            current = node.parent();
        }
        return factor;
    }
}
