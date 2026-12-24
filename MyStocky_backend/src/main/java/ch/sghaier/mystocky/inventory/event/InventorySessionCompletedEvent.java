package ch.sghaier.mystocky.inventory.event;

import java.time.LocalDateTime;

public record InventorySessionCompletedEvent(
    String sessionId,
    String locationCode,
    double totalVariance,
    int adjustmentCount,
    LocalDateTime timestamp
) {}
