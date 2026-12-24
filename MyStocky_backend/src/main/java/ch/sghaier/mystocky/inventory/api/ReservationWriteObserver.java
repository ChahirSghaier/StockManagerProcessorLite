package ch.sghaier.mystocky.inventory.api;

public interface ReservationWriteObserver {
    void reservationConsumed(String productId, String locationCode);
}
