package ch.sghaier.mystocky.inventory.application.adjustment;

import java.math.BigDecimal;
import java.util.List;

public record InventoryAdjustmentResult(String adjustmentId, String locationCode, List<Line> lines) {
    public record Line(String productId, BigDecimal expectedQuantity, BigDecimal countedQuantity,
                       BigDecimal difference, String adjustmentType) {}
}
