package ch.sghaier.mystocky.procurement.domain;

public enum PurchaseOrderStatus {
    DRAFT,
    PENDING,
    APPROVED,
    RECEIVING,
    CLOSED,
    CANCELLED;

    public boolean canTransitionTo(PurchaseOrderStatus target) {
        if (this == CLOSED || this == CANCELLED) return false;
        if (target == CANCELLED) return true;
        return target.ordinal() > this.ordinal();
    }

    public boolean isTerminal() {
        return this == CLOSED || this == CANCELLED;
    }

    public boolean canReceive() {
        return this == APPROVED || this == RECEIVING;
    }
}
