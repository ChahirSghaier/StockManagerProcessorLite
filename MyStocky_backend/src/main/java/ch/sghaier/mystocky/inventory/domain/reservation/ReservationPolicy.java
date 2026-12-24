package ch.sghaier.mystocky.inventory.domain.reservation;

public class ReservationPolicy {

    public void validateCreate(double quantity, double availableQuantity) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Reservation quantity must be positive");
        }
        if (availableQuantity < 0) {
            throw new IllegalStateException("Cannot reserve: available quantity is negative");
        }
        if (quantity > availableQuantity) {
            throw new IllegalArgumentException(
                "Insufficient available quantity: requested " + quantity
                + ", available " + availableQuantity);
        }
    }

    public void validateConsume(Reservation reservation) {
        if (!reservation.isActive()) {
            throw new IllegalStateException("Cannot consume reservation in state: " + reservation.status());
        }
    }

    public void validateCancel(Reservation reservation) {
        if (!reservation.isActive()) {
            throw new IllegalStateException("Cannot cancel reservation in state: " + reservation.status());
        }
    }
}
