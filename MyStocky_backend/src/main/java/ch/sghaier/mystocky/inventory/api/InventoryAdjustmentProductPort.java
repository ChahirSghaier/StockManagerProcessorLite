package ch.sghaier.mystocky.inventory.api;

public interface InventoryAdjustmentProductPort {
    AdjustmentProduct requireProduct(String productId);

    record AdjustmentProduct(String id, String sku, String unit) {}
}
