package ch.sghaier.mystocky.exception;

public abstract class BusinessException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final String code;
    private final String field;

    protected BusinessException(String message) {
        this(message, null, null);
    }

    protected BusinessException(String message, String code, String field) {
        super(message);
        this.code = code;
        this.field = field;
    }

    public String getCode() { return code; }
    public String getField() { return field; }
}
