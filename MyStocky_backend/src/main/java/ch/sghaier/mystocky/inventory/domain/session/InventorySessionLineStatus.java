package ch.sghaier.mystocky.inventory.domain.session;

public enum InventorySessionLineStatus {
    PENDING,
    COUNTED,
    MATCH,
    SHORTAGE,
    OVERAGE,
    CORRECTED;

    public boolean isResolved() {
        return this == MATCH || this == CORRECTED;
    }
}
