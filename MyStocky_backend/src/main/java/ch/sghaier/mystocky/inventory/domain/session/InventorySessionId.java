package ch.sghaier.mystocky.inventory.domain.session;

import java.util.UUID;

public record InventorySessionId(UUID value) {
    public InventorySessionId {
        if (value == null) throw new IllegalArgumentException("Session ID must not be null");
    }

    public static InventorySessionId generate() {
        return new InventorySessionId(UUID.randomUUID());
    }

    public static InventorySessionId fromString(String s) {
        return new InventorySessionId(UUID.fromString(s));
    }

    @Override
    public String toString() {
        return value.toString();
    }
}
