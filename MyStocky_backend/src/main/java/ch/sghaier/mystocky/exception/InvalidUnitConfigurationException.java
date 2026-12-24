package ch.sghaier.mystocky.exception;

import lombok.Getter;

import java.util.Collections;
import java.util.List;

@Getter
public class InvalidUnitConfigurationException extends RuntimeException {

    private final transient List<UnitValidationError> errors;

    public InvalidUnitConfigurationException(List<UnitValidationError> errors) {
        super("Configuration des unites invalide");
        this.errors = errors != null ? Collections.unmodifiableList(errors) : List.of();
    }

    public InvalidUnitConfigurationException(String message, List<UnitValidationError> errors) {
        super(message);
        this.errors = errors != null ? Collections.unmodifiableList(errors) : List.of();
    }
}
