package ch.sghaier.mystocky.inventory.application.session;

import java.math.BigDecimal;

public record RecordInventoryCountCommand(
        String sessionId,
        String productId,
        String unit,
        BigDecimal countedQuantity) {}
