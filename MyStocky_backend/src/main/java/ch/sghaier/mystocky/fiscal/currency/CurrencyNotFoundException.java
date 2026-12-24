package ch.sghaier.mystocky.fiscal.currency;

import ch.sghaier.mystocky.exception.BusinessException;

/**
 * Exception levée lorsqu'une devise demandée n'est pas supportée ou absente du CurrencyRegistry (S20.1).
 */
public class CurrencyNotFoundException extends BusinessException {

    private final String currencyCode;

    public CurrencyNotFoundException(String currencyCode) {
        super("Devise non supportée ou non trouvée : " + currencyCode, "CURRENCY_NOT_FOUND", "currency");
        this.currencyCode = currencyCode;
    }

    public String getCurrencyCode() {
        return currencyCode;
    }
}
