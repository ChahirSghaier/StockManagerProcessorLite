package ch.sghaier.mystocky.pricing.domain.tax;

import ch.sghaier.mystocky.exception.BusinessException;

/** Exception déterministe levée lors d'un échec de résolution fiscale sans fallback. */
public class TaxResolutionException extends BusinessException {
    public TaxResolutionException(String message) {
        super(message);
    }
}
