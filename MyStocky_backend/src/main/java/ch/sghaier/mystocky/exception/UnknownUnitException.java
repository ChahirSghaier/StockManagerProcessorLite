package ch.sghaier.mystocky.exception;

public class UnknownUnitException extends BusinessException {
    public UnknownUnitException(String rawValue) {
        super("Unknown unit: '" + rawValue + "'");
    }
}
