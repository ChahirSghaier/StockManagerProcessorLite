package ch.sghaier.mystocky.inventory.api.dto;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public record InventorySessionLineResponse(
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
    String status
) {
    public static InventorySessionLineResponse from(InventorySessionLine line) {
        return from(line, null, null);
    }

    public static InventorySessionLineResponse from(InventorySessionLine line, String label, String sku) {
        return new InventorySessionLineResponse(
            line.getId().toString(),
            line.getProductId(),
            label,
            sku,
            line.getLocationCode(),
            line.getUnit(),
            line.getExpectedQuantity(),
            line.getCountedQuantity(),
            line.getDifference(),
            line.getReason(),
            line.getCountedAt(),
            line.getCountedBy(),
            line.getStatus().name()
        );
    }
}
