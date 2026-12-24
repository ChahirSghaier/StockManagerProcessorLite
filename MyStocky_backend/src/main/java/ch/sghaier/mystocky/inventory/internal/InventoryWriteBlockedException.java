package ch.sghaier.mystocky.inventory.internal;

public class InventoryWriteBlockedException extends RuntimeException {
    public InventoryWriteBlockedException(String message) {
        super(message);
    }
}
