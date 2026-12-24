package ch.sghaier.mystocky.inventory.domain.reservation.events;

import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import java.time.Instant;

public record ReservationCreatedEvent(
    ReservationId reservationId,
    String productId,
    String unit,
    double quantity,
    Instant expiresAt,
    Instant timestamp
) {
    public ReservationCreatedEvent(ReservationId reservationId, String productId, String unit,
                                    double quantity, Instant expiresAt) {
        this(reservationId, productId, unit, quantity, expiresAt, Instant.now());
    }
}
