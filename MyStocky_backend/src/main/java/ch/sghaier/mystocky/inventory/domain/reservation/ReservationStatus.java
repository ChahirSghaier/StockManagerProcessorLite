package ch.sghaier.mystocky.inventory.domain.reservation;

public enum ReservationStatus {
    ACTIVE,
    CONSUMED,
    CANCELLED,
    EXPIRED;

    public boolean isTerminal() {
        return this != ACTIVE;
    }

    public boolean canTransitionTo(ReservationStatus target) {
        if (this != ACTIVE) return false;
        return target == CONSUMED || target == CANCELLED;
    }
}
