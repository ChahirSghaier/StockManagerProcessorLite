package ch.sghaier.mystocky.inventory.internal.reservation;

import java.time.Instant;

public record InventoryAvailability(
    String productId,
    String unit,
    double physicalQuantity,
    double reservedQuantity,
    double availableQuantity,
    int reservationCount,
    Instant computedAt
) {
    public InventoryAvailability(String productId, String unit,
                                  double physicalQuantity, double reservedQuantity, int reservationCount) {
        this(productId, unit, physicalQuantity, reservedQuantity,
            physicalQuantity - reservedQuantity, reservationCount, Instant.now());
    }
}
