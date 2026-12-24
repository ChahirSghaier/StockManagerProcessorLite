package ch.sghaier.mystocky.pricing.internal.persistence;

public final class MoneyPersistenceException extends IllegalArgumentException {
    private static final long serialVersionUID = 1L;

    public MoneyPersistenceException(String message, Throwable cause) {
        super(message, cause);
    }

    public MoneyPersistenceException(String message) {
        super(message);
    }
}
