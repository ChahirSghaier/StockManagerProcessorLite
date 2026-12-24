package ch.sghaier.mystocky.returns.domain;

public enum ReturnOrderStatus {
    DRAFT,
    CONFIRMED,
    COMPLETED,
    CANCELLED;

    public boolean isTerminal() { return this == COMPLETED || this == CANCELLED; }
    public boolean canComplete() { return this == CONFIRMED; }
}
