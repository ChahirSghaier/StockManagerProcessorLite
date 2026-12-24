package ch.sghaier.mystocky.inventory.domain.reservation.events;

import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import java.time.Instant;

public record ReservationCancelledEvent(
    ReservationId reservationId,
    String productId,
    String unit,
    double quantity,
    Instant timestamp
) {
    public ReservationCancelledEvent(ReservationId reservationId, String productId, String unit, double quantity) {
        this(reservationId, productId, unit, quantity, Instant.now());
    }
}
