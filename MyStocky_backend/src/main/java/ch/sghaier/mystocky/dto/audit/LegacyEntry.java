package ch.sghaier.mystocky.dto.audit;

public record LegacyEntry(String value, String normalizedTo, long count) {}
