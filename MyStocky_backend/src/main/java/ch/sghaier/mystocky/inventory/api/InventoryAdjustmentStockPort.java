package ch.sghaier.mystocky.inventory.api;

import java.math.BigDecimal;

public interface InventoryAdjustmentStockPort {
    boolean write(AdjustmentMovement movement);

    record AdjustmentMovement(
            String adjustmentId,
            String productId,
            String sku,
            String unit,
            String locationCode,
            BigDecimal quantity,
            boolean increase,
            String idempotencyKey) {}
}
