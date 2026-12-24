package ch.sghaier.mystocky.exception;

public class ConflictException extends BusinessException {
    private static final long serialVersionUID = 1L;

    public ConflictException(String message) {
        super(message);
    }

    public ConflictException(String message, String code, String field) {
        super(message, code, field);
    }
}
