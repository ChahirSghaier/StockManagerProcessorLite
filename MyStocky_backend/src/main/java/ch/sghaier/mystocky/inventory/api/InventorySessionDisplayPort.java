package ch.sghaier.mystocky.inventory.api;

import java.util.Map;
import java.util.Set;

public interface InventorySessionDisplayPort {
    InventorySessionDisplayData load(String userId, Set<String> productIds);

    record InventorySessionDisplayData(String userDisplayName, Map<String, ProductDisplay> products) {}

    record ProductDisplay(String label, String sku) {}
}
