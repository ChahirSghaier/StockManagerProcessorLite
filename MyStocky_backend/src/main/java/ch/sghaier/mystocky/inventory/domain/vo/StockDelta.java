package ch.sghaier.mystocky.inventory.domain.vo;

import ch.sghaier.mystocky.inventory.domain.enums.MovementType;
import ch.sghaier.mystocky.inventory.domain.enums.OriginType;

public record StockDelta(
    String productId,
    String unit,
    String locationCode,
    double quantity,
    MovementType movementType,
    OriginType originType,
    String originId
) {}
