package ch.sghaier.mystocky.inventory.api.dto;

import ch.sghaier.mystocky.inventory.internal.reservation.InventoryAvailability;
import java.time.Instant;

public record InventoryAvailabilityResponse(
    String productId,
    String unit,
    double physicalQuantity,
    double reservedQuantity,
    double availableQuantity,
    int reservationCount,
    Instant computedAt
) {
    public static InventoryAvailabilityResponse from(InventoryAvailability a) {
        return new InventoryAvailabilityResponse(
            a.productId(), a.unit(),
            a.physicalQuantity(), a.reservedQuantity(),
            a.availableQuantity(), a.reservationCount(),
            a.computedAt()
        );
    }
}
