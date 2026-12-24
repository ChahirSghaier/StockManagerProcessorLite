package ch.sghaier.mystocky.exception;

public record UnitValidationError(String code, String field, Object rejectedValue, String message) {}
