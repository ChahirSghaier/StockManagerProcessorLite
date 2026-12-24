package ch.sghaier.mystocky.stock.domain;

public record StockInitializationResult(
        String requestId,
        String movementId,
        String productId,
        String locationCode,
        double quantity,
        String unit,
        double previousBalance,
        double newBalance,
        String timestamp,
        String executedBy) {}
