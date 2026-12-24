package ch.sghaier.mystocky.domain.stock.dto;

import ch.sghaier.mystocky.dto.stock.BalanceInfo;

public record StockAdjustmentResponse(
        boolean success,
        String requestId,
        String movementId,
        String productId,
        String locationCode,
        double quantityDelta,
        String unit,
        double previousBalance,
        double newBalance,
        String reason,
        String reference,
        BalanceInfo balance,
        String timestamp,
        String executedBy,
        String intentLogId
) {
}
