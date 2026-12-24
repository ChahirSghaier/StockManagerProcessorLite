package ch.sghaier.mystocky.inventory.event;

import java.time.LocalDateTime;

public record InventorySessionLineCountedEvent(
    String sessionId,
    String productId,
    double physicalQuantity,
    double variance,
    LocalDateTime timestamp
) {}
