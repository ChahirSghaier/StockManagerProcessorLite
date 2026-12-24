package ch.sghaier.mystocky.inventory.domain.session.exception;

public class InventorySessionAlreadyOpenException extends RuntimeException {
    public InventorySessionAlreadyOpenException(String message) {
        super(message);
    }
}
