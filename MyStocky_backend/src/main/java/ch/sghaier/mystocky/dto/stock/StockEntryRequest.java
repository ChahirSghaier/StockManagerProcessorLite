package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record StockEntryRequest(
    @NotBlank(message = "productId is required")
    @JsonProperty("productId")
    String productId,

    @NotBlank(message = "locationCode is required")
    @JsonProperty("locationCode")
    String locationCode,

    @NotNull(message = "quantity is required")
    @Positive(message = "quantity must be positive")
    @JsonProperty("quantity")
    Double quantity,

    @NotBlank(message = "unit is required")
    @JsonProperty("unit")
    String unit,

    @NotBlank(message = "reason is required")
    @JsonProperty("reason")
    String reason,

    @JsonProperty("sourceReference")
    String sourceReference,

    @JsonProperty("notes")
    String notes,

    @JsonProperty("idempotencyKey")
    String idempotencyKey
) {

    public StockEntryRequest(String productId, String locationCode, Double quantity, String unit,
                             String reason, String sourceReference, String notes) {
        this(productId, locationCode, quantity, unit, reason, sourceReference, notes, null);
    }
}
