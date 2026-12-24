package ch.sghaier.mystocky.services.stock.migration;

import ch.sghaier.mystocky.exception.BusinessException;

public class MigrationFailFastException extends BusinessException {
    public MigrationFailFastException(String message) {
        super("MIGRATION STOP — " + message);
    }
}
