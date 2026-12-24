package ch.sghaier.mystocky.inventory.domain.model;

import ch.sghaier.mystocky.inventory.domain.enums.MovementType;
import ch.sghaier.mystocky.inventory.domain.enums.OriginType;
import java.time.LocalDateTime;

public class StockMovement {
    private final String id;
    private final String productId;
    private final String sku;
    private final String unit;
    private final String unitCode;
    private final String sourceLocationCode;
    private final String destinationLocationCode;
    private final double quantity;
    private final MovementType type;
    private final OriginType originType;
    private final String originId;
    private final String referenceId;
    private final String referenceNumber;
    private final String notes;
    private final String idempotencyKey;
    private final LocalDateTime timestamp;
    private final String userId;

    public StockMovement(String id, String productId, String sku, String unit, String unitCode,
                         String sourceLocationCode, String destinationLocationCode,
                         double quantity, MovementType type, OriginType originType,
                         String originId, String referenceId, String referenceNumber,
                         String notes, String idempotencyKey, LocalDateTime timestamp, String userId) {
        if (quantity < 0) throw new IllegalArgumentException("quantity cannot be negative");
        if (type == MovementType.IN && sourceLocationCode != null)
            throw new IllegalArgumentException("IN movement must not have sourceLocationCode");
        if (type == MovementType.OUT && destinationLocationCode != null)
            throw new IllegalArgumentException("OUT movement must not have destinationLocationCode");
        if (type == MovementType.TRANSFER && (sourceLocationCode == null || destinationLocationCode == null))
            throw new IllegalArgumentException("TRANSFER movement must have both source and destination location codes");
        this.id = id;
        this.productId = productId;
        this.sku = sku;
        this.unit = unit;
        this.unitCode = unitCode;
        this.sourceLocationCode = sourceLocationCode;
        this.destinationLocationCode = destinationLocationCode;
        this.quantity = quantity;
        this.type = type;
        this.originType = originType;
        this.originId = originId;
        this.referenceId = referenceId;
        this.referenceNumber = referenceNumber;
        this.notes = notes;
        this.idempotencyKey = idempotencyKey;
        this.timestamp = timestamp;
        this.userId = userId;
    }

    public String getId() { return id; }
    public String getProductId() { return productId; }
    public String getSku() { return sku; }
    public String getUnit() { return unit; }
    public String getUnitCode() { return unitCode; }
    public String getSourceWarehouseCode() { return sourceLocationCode; }
    public String getDestinationWarehouseCode() { return destinationLocationCode; }
    public double getQuantity() { return quantity; }
    public MovementType getType() { return type; }
    public OriginType getOriginType() { return originType; }
    public String getOriginId() { return originId; }
    public String getReferenceId() { return referenceId; }
    public String getReferenceNumber() { return referenceNumber; }
    public String getNotes() { return notes; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public LocalDateTime getTimestamp() { return timestamp; }
    public String getUserId() { return userId; }
}
