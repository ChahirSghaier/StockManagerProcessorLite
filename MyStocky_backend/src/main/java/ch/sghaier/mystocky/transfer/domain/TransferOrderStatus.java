package ch.sghaier.mystocky.transfer.domain;

public enum TransferOrderStatus {
    DRAFT,
    COMPLETED,
    CANCELLED;

    public boolean isTerminal() {
        return this == COMPLETED || this == CANCELLED;
    }

    public boolean canExecute() {
        return this == DRAFT;
    }
}
