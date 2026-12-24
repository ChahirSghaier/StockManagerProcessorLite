package ch.sghaier.mystocky.inventory.application.session;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record InventorySessionLineView(
        String id,
        String productId,
        String label,
        String sku,
        String locationCode,
        String unit,
        BigDecimal expectedQuantity,
        BigDecimal countedQuantity,
        BigDecimal difference,
        String reason,
        LocalDateTime countedAt,
        String countedBy,
        String status) {}
