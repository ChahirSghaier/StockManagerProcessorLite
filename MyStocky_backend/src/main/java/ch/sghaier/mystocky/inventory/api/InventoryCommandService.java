package ch.sghaier.mystocky.inventory.api;

import ch.sghaier.mystocky.inventory.domain.vo.StockDelta;
import ch.sghaier.mystocky.inventory.domain.vo.UnitQuantity;
import java.util.List;

public interface InventoryCommandService {
    void recordInMovement(String productId, String locationCode, String unit, double quantity, String originType, String originId);
    void recordOutMovement(String productId, String locationCode, String unit, double quantity, String originType, String originId);
    void recordTransfer(String productId, String sourceLocationCode, String destinationLocationCode, String unit, double quantity, String originId);
    void applyAdjustment(String productId, String locationCode, String unit, double newQuantity, String reason);
    void applyDeltas(List<StockDelta> deltas);
}
