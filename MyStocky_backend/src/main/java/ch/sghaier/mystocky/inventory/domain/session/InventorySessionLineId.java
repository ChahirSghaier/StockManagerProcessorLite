package ch.sghaier.mystocky.inventory.domain.session;

import java.util.UUID;

public record InventorySessionLineId(UUID value) {
    public InventorySessionLineId {
        if (value == null) throw new IllegalArgumentException("Line ID must not be null");
    }

    public static InventorySessionLineId generate() {
        return new InventorySessionLineId(UUID.randomUUID());
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
