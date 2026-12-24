package ch.sghaier.mystocky.fiscal;

import ch.sghaier.mystocky.exception.BusinessException;

public class FiscalLocalizationException extends BusinessException {
    public FiscalLocalizationException(String message) {
        super(message);
    }
}
