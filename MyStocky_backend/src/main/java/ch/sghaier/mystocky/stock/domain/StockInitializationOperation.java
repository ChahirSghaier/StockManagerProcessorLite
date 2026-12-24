package ch.sghaier.mystocky.stock.domain;

public record StockInitializationOperation(
        String requestKey,
        String payloadFingerprint,
        StockInitializationResult result) {}
