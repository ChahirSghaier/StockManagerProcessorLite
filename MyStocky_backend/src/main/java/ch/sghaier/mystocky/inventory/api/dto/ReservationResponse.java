package ch.sghaier.mystocky.inventory.api.dto;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import java.time.Instant;

public record ReservationResponse(
    String id,
    String productId,
    String unit,
    String locationCode,
    double quantity,
    String status,
    Instant createdAt,
    Instant expiresAt,
    String contextType,
    String contextId
) {
    public static ReservationResponse from(Reservation r) {
        return new ReservationResponse(
            r.id().toString(),
            r.productId(),
            r.unit(),
            r.locationCode(),
            r.quantity(),
            r.status().name(),
            r.createdAt(),
            r.expiresAt(),
            r.contextType(),
            r.contextId()
        );
    }
}
