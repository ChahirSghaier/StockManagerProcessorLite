package ch.sghaier.mystocky.inventory.domain.reservation;

import java.util.UUID;

public record ReservationId(UUID value) {
    public ReservationId {
        if (value == null) throw new IllegalArgumentException("Reservation ID must not be null");
    }

    public static ReservationId generate() {
        return new ReservationId(UUID.randomUUID());
    }

    public static ReservationId fromString(String s) {
        return new ReservationId(UUID.fromString(s));
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
