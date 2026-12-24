package ch.sghaier.mystocky.dto.rule;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public record StockRules(
    Map<String, Integer> stockByUnit,
    Map<String, Integer> reservedByUnit,
    Map<String, Integer> sellableByUnit,
    boolean stockLimited,
    String stockSource
) {
    public StockRules {
        if (stockByUnit == null) stockByUnit = Map.of();
        if (reservedByUnit == null) reservedByUnit = Map.of();
        if (sellableByUnit == null) sellableByUnit = computeSellable(stockByUnit, reservedByUnit);
        if (stockSource == null || stockSource.isBlank()) stockSource = "NONE";
    }

    public static StockRules none() {
        return new StockRules(Map.of(), Map.of(), Map.of(), false, "NONE");
    }

    private static Map<String, Integer> computeSellable(Map<String, Integer> stock, Map<String, Integer> reserved) {
        Map<String, Integer> sellable = new HashMap<>();
        for (String unit : stock.keySet()) {
            int available = stock.getOrDefault(unit, 0);
            int reservedQty = reserved.getOrDefault(unit, 0);
            sellable.put(unit, Math.max(0, available - reservedQty));
        }
        for (String unit : reserved.keySet()) {
            if (!sellable.containsKey(unit)) {
                sellable.put(unit, Math.max(0, 0 - reserved.getOrDefault(unit, 0)));
            }
        }
        return Collections.unmodifiableMap(sellable);
    }
}
