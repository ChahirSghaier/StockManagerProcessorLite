package ch.sghaier.mystocky.domain.stock.domain;

import java.time.Instant;

public record StockBalance(
        String productId,
        String locationId,
        double currentQuantity,
        String lastMovementId,
        Instant updatedAt
) {
    public static StockBalance empty(String productId, String locationId) {
        return new StockBalance(productId, locationId, 0.0d, null, Instant.now());
    }
}
