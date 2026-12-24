package ch.sghaier.mystocky.sales.domain;

import java.util.UUID;

public record SalesOrderId(UUID value) {
    public SalesOrderId {
        if (value == null) throw new IllegalArgumentException("SalesOrder ID must not be null");
    }
    public static SalesOrderId generate() { return new SalesOrderId(UUID.randomUUID()); }
    public static SalesOrderId fromString(String s) { return new SalesOrderId(UUID.fromString(s)); }
    @Override public String toString() { return value.toString(); }
}
