package ch.sghaier.mystocky.inventory.event;

import java.time.LocalDateTime;

public record TransferCreatedEvent(
    String productId,
    String sourceLocationCode,
    String destinationLocationCode,
    String unit,
    double quantity,
    LocalDateTime timestamp
) {}
