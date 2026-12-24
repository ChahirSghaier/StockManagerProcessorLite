package ch.sghaier.mystocky.inventory.api.dto;

import java.math.BigDecimal;

public record RecordCountRequest(
    String productId,
    String unit,
    BigDecimal countedQuantity,
    String reason
) {}
