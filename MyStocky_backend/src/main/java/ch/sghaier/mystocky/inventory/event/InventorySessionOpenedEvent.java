package ch.sghaier.mystocky.inventory.event;

import java.time.LocalDateTime;

public record InventorySessionOpenedEvent(
    String sessionId,
    String locationCode,
    LocalDateTime timestamp
) {}
