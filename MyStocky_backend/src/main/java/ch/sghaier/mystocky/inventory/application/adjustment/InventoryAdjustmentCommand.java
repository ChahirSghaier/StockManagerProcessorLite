package ch.sghaier.mystocky.inventory.application.adjustment;

import java.math.BigDecimal;
import java.util.List;

public record InventoryAdjustmentCommand(
        String locationCode,
        String idempotencyKey,
        List<Item> items) {

    public record Item(String productId, BigDecimal countedQuantity) {}
}
