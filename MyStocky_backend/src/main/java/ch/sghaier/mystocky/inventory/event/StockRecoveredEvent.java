package ch.sghaier.mystocky.inventory.event;

import java.time.LocalDateTime;

public record StockRecoveredEvent(
    String productId,
    String locationCode,
    String unit,
    double currentQuantity,
    double thresholdMin,
    LocalDateTime timestamp
) {}
