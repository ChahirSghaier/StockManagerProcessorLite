package ch.sghaier.mystocky.inventory.domain.reservation.events;

import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import java.time.Instant;

public record ReservationExpiredEvent(
    ReservationId reservationId,
    String productId,
    String unit,
    double quantity,
    Instant timestamp
) {
    public ReservationExpiredEvent(ReservationId reservationId, String productId, String unit, double quantity) {
        this(reservationId, productId, unit, quantity, Instant.now());
    }
}
