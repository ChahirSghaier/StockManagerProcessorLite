package ch.sghaier.mystocky.sales.domain;

public enum SalesOrderStatus {
    DRAFT,
    CONFIRMED,
    FULFILLED,
    CANCELLED;

    public boolean isTerminal() { return this == FULFILLED || this == CANCELLED; }
    public boolean canFulfill() { return this == CONFIRMED; }
}
