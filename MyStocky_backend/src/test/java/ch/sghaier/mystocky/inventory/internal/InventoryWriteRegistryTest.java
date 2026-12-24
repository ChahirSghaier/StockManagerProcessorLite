package ch.sghaier.mystocky.inventory.internal;

import org.junit.jupiter.api.Test;

import static ch.sghaier.mystocky.inventory.internal.WritePathCategory.COMMAND_WRITE;
import static org.junit.jupiter.api.Assertions.assertEquals;

class InventoryWriteRegistryTest {

    @Test
    void classifiesKnownPurchaseReceiptAdapterAsCommandWrite() {
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "InventoryStockWritePortAdapter", "recordReceipt"));
    }

    @Test
    void classifiesOtherInventoryAclWritersExplicitly() {
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "InventoryMovementWritePortAdapter", "writeOut"));
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "InventoryReturnStockPortAdapter", "writeIn"));
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "InventorySalesPortAdapter", "writeOut"));
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "InventorySalesPortAdapter", "consume"));
        assertEquals(COMMAND_WRITE, InventoryWriteRegistry.classify(
                "ReservationWriteObserverAdapter", "reservationConsumed"));
    }
}
