package ch.sghaier.mystocky.inventory.internal;

import java.time.LocalDateTime;

public record InventoryDriftReport(
    String productId,
    String locationCode,
    String unit,
    DriftType driftType,
    double expectedValue,
    double actualValue,
    Severity severity,
    LocalDateTime detectedAt
) {
    public enum DriftType {
        QUANTITY_MISMATCH,
        MISSING_MOVEMENT,
        ORPHAN_MOVEMENT,
        UNIT_DRIFT
    }

    public enum Severity {
        LOW, MEDIUM, HIGH
    }
}
