package ch.sghaier.mystocky.transfer.api.immediate;

public interface StockAvailabilityPort {
    double currentQuantity(String productId, String locationCode);
}
