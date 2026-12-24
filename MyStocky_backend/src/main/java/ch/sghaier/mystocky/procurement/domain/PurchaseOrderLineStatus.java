package ch.sghaier.mystocky.procurement.domain;

public enum PurchaseOrderLineStatus {
    PENDING,
    PARTIAL,
    COMPLETE;

    public boolean isTerminal() {
        return this == COMPLETE;
    }
}
