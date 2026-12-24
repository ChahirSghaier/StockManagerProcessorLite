package ch.sghaier.mystocky.inventory.domain.session.exception;

public class EmptyInventorySessionException extends RuntimeException {
    public EmptyInventorySessionException(String message) {
        super(message);
    }
}
