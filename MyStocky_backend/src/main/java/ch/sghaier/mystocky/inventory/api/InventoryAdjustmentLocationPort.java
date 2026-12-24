package ch.sghaier.mystocky.inventory.api;

public interface InventoryAdjustmentLocationPort {
    void requireKnownLocation(String locationCode);
}
