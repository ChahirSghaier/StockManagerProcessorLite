package ch.sghaier.mystocky.domain.stock.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record StockAdjustmentRequest(
        @NotBlank(message = "productId is required") String productId,
        @NotBlank(message = "locationCode is required") String locationCode,
        @NotNull(message = "quantityDelta is required") Double quantityDelta,
        @NotBlank(message = "unit is required") String unit,
        @NotBlank(message = "reason is required") String reason,
        @NotBlank(message = "reference is required") String reference
) {
}
