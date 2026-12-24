package ch.sghaier.mystocky.inventory.event;

import ch.sghaier.mystocky.inventory.domain.enums.MovementType;
import ch.sghaier.mystocky.inventory.domain.enums.OriginType;
import java.time.LocalDateTime;

public record StockAdjustedEvent(
    String productId,
    String locationCode,
    String unit,
    double quantity,
    MovementType movementType,
    OriginType originType,
    String originId,
    LocalDateTime timestamp
) {}
