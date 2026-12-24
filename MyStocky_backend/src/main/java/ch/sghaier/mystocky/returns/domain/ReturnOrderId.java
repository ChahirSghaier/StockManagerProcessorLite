package ch.sghaier.mystocky.returns.domain;

import java.util.UUID;

public record ReturnOrderId(UUID value) {
    public ReturnOrderId { if (value == null) throw new IllegalArgumentException("ReturnOrder ID must not be null"); }
    public static ReturnOrderId generate() { return new ReturnOrderId(UUID.randomUUID()); }
    public static ReturnOrderId fromString(String s) { return new ReturnOrderId(UUID.fromString(s)); }
    @Override public String toString() { return value.toString(); }
}
