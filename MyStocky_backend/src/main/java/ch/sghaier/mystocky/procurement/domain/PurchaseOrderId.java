package ch.sghaier.mystocky.procurement.domain;

import java.util.UUID;

public record PurchaseOrderId(UUID value) {
    public PurchaseOrderId {
        if (value == null) throw new IllegalArgumentException("PurchaseOrder ID must not be null");
    }

    public static PurchaseOrderId generate() {
        return new PurchaseOrderId(UUID.randomUUID());
    }

    public static PurchaseOrderId fromString(String s) {
        return new PurchaseOrderId(UUID.fromString(s));
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
