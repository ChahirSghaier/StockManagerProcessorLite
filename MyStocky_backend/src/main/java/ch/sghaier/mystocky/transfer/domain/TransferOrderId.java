package ch.sghaier.mystocky.transfer.domain;

import java.util.UUID;

public record TransferOrderId(UUID value) {
    public TransferOrderId {
        if (value == null) throw new IllegalArgumentException("TransferOrder ID must not be null");
    }
    public static TransferOrderId generate() {
        return new TransferOrderId(UUID.randomUUID());
    }
    public static TransferOrderId fromString(String s) {
        return new TransferOrderId(UUID.fromString(s));
    }
    @Override
    public String toString() { return value.toString(); }
}
