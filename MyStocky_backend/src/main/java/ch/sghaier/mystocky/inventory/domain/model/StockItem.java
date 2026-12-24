package ch.sghaier.mystocky.inventory.domain.model;

import java.time.LocalDateTime;

public class StockItem {
    private final String productId;
    private final String locationCode;
    private final String unitName;
    private final String unitCode;
    private final double currentQuantity;
    private final LocalDateTime lastMovementTimestamp;

    public StockItem(String productId, String locationCode, String unitName, String unitCode, double currentQuantity, LocalDateTime lastMovementTimestamp) {
        if (currentQuantity < 0) throw new IllegalArgumentException("currentQuantity cannot be negative");
        this.productId = productId;
        this.locationCode = locationCode;
        this.unitName = unitName;
        this.unitCode = unitCode;
        this.currentQuantity = currentQuantity;
        this.lastMovementTimestamp = lastMovementTimestamp;
    }

    public String getProductId() { return productId; }
    public String getLocationCode() { return locationCode; }
    public String getUnitName() { return unitName; }
    public String getUnitCode() { return unitCode; }
    public double getCurrentQuantity() { return currentQuantity; }
    public LocalDateTime getLastMovementTimestamp() { return lastMovementTimestamp; }
}
