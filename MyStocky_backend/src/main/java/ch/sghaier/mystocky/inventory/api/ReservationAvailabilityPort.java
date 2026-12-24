package ch.sghaier.mystocky.inventory.api;

public interface ReservationAvailabilityPort {
    double availableQuantity(String productId, String unit);
}
