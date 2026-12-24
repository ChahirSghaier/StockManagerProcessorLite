package ch.sghaier.mystocky.exception;

public class ForbiddenException extends BusinessException{
    private static final long serialVersionUID = 1L;

    protected ForbiddenException(String message) {
        super(message);
    }
}
