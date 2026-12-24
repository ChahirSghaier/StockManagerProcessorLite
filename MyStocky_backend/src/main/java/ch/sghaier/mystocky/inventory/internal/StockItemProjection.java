package ch.sghaier.mystocky.inventory.internal;

import java.time.LocalDateTime;

public record StockItemProjection(
    String productId,
    String locationCode,
    String unit,
    String unitCode,
    double quantity,
    LocalDateTime lastMovementTimestamp,
    ProjectionSource source
) {
    public enum ProjectionSource { FULL_REBUILD, CACHE_READ }
}
