package ch.sghaier.mystocky.procurement.domain;

import java.util.UUID;

public record SupplierId(UUID value) {
    public SupplierId {
        if (value == null) throw new IllegalArgumentException("Supplier ID must not be null");
    }

    public static SupplierId generate() {
        return new SupplierId(UUID.randomUUID());
    }

    public static SupplierId fromString(String s) {
        return new SupplierId(UUID.fromString(s));
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
