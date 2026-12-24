package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.StockRules;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DefaultStockOverlay implements StockOverlay {

    private final ReservationService reservationService;

    @Override
    public StockRules apply(ProductContextBuilder builder) {
        EffectiveUnitRules unitRules = builder.unit().getRules();
        Map<String, Integer> stockByUnit = builder.getContext().stockByUnit();
        Map<String, Integer> available = stockByUnit != null ? new HashMap<>(stockByUnit) : Map.of();

        Map<String, Integer> reservedByUnit = resolveReservedByUnit(builder.getProductId());
        Map<String, Integer> sellable = new HashMap<>();
        for (String unit : available.keySet()) {
            int avail = available.getOrDefault(unit, 0);
            int reserved = reservedByUnit.getOrDefault(unit, 0);
            sellable.put(unit, Math.max(0, avail - reserved));
        }

        boolean stockLimited = false;
        if (unitRules != null && unitRules.allowedUnits() != null && !available.isEmpty()) {
            for (String unit : unitRules.allowedUnits()) {
                Integer qty = sellable.getOrDefault(unit, 0);
                if (qty <= 0) {
                    stockLimited = true;
                    break;
                }
            }
        }

        String source = available.isEmpty() ? "NONE" : "REALTIME";
        StockRules rules = new StockRules(available, reservedByUnit, sellable, stockLimited, source);
        builder.stock().setRules(rules);
        builder.trace("DefaultStockOverlay", "source=" + source + " limited=" + stockLimited
            + " stock=" + available.size() + " reserved=" + reservedByUnit.size());
        return rules;
    }

    protected Map<String, Integer> resolveReservedByUnit(String productId) {
        if (productId == null) return Map.of();
        return reservationService.getReservedByUnit(productId);
    }
}
