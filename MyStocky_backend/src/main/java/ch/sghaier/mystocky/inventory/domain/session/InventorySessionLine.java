package ch.sghaier.mystocky.inventory.domain.session;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;

public class InventorySessionLine {
    private final InventorySessionLineId id;
    private final InventorySessionId sessionId;
    private final String productId;
    private final String locationCode;
    private final String unit;
    private final BigDecimal expectedQuantity;
    private BigDecimal countedQuantity;
    private BigDecimal difference;
    private String reason;
    private LocalDateTime countedAt;
    private String countedBy;
    private InventorySessionLineStatus status;

    public InventorySessionLine(InventorySessionId sessionId, String productId,
                                 String locationCode, String unit,
                                 BigDecimal expectedQuantity) {
        this.id = InventorySessionLineId.generate();
        this.sessionId = Objects.requireNonNull(sessionId, "sessionId must not be null");
        this.productId = productId;
        this.locationCode = locationCode;
        this.unit = unit;
        this.expectedQuantity = expectedQuantity;
        this.countedQuantity = null;
        this.difference = BigDecimal.ZERO;
        this.reason = null;
        this.countedAt = null;
        this.countedBy = null;
        this.status = InventorySessionLineStatus.PENDING;
    }

    public void recordCount(BigDecimal countedQuantity, String reason, String countedBy) {
        if (countedQuantity == null || countedQuantity.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("countedQuantity must be non-negative");
        }
        this.countedQuantity = countedQuantity;
        this.difference = countedQuantity.subtract(expectedQuantity);
        this.reason = reason;
        this.countedAt = LocalDateTime.now();
        this.countedBy = countedBy;
        this.status = difference.compareTo(BigDecimal.ZERO) == 0
            ? InventorySessionLineStatus.MATCH
            : difference.compareTo(BigDecimal.ZERO) > 0
                ? InventorySessionLineStatus.OVERAGE
                : InventorySessionLineStatus.SHORTAGE;
    }

    public boolean needsAdjustment() {
        return status == InventorySessionLineStatus.SHORTAGE || status == InventorySessionLineStatus.OVERAGE;
    }

    /**
     * Infrastructure only. Reconstructs an existing line from persistence.
     * Does not validate invariants (assumes they were validated when the line
     * was initially created). Not intended for use by application services.
     */
    public static InventorySessionLine reconstruct(InventorySessionLineId id, InventorySessionId sessionId,
                                                    String productId, String locationCode, String unit,
                                                    BigDecimal expectedQuantity, BigDecimal countedQuantity,
                                                    BigDecimal difference, String reason,
                                                    LocalDateTime countedAt, String countedBy,
                                                    InventorySessionLineStatus status) {
        InventorySessionLine line = new InventorySessionLine(sessionId, productId, locationCode, unit, expectedQuantity);
        line.countedQuantity = countedQuantity;
        line.difference = difference;
        line.reason = reason;
        line.countedAt = countedAt;
        line.countedBy = countedBy;
        line.status = status;
        return line;
    }

    public InventorySessionLineId getId() { return id; }
    public InventorySessionId getSessionId() { return sessionId; }
    public String getProductId() { return productId; }
    public String getLocationCode() { return locationCode; }
    public String getUnit() { return unit; }
    public BigDecimal getExpectedQuantity() { return expectedQuantity; }
    public BigDecimal getCountedQuantity() { return countedQuantity; }
    public BigDecimal getDifference() { return difference; }
    public String getReason() { return reason; }
    public LocalDateTime getCountedAt() { return countedAt; }
    public String getCountedBy() { return countedBy; }
    public InventorySessionLineStatus getStatus() { return status; }
}
