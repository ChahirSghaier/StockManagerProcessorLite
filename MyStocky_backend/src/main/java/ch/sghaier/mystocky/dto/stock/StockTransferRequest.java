package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record StockTransferRequest(
    @NotBlank(message = "productId is required")
    @JsonProperty("productId")
    String productId,

    @NotBlank(message = "sourceLocation is required")
    @JsonProperty("sourceLocation")
    String sourceLocation,

    @NotBlank(message = "destinationLocation is required")
    @JsonProperty("destinationLocation")
    String destinationLocation,

    @NotNull(message = "quantity is required")
    @Positive(message = "quantity must be positive")
    @JsonProperty("quantity")
    Double quantity,

    @NotBlank(message = "unit is required")
    @JsonProperty("unit")
    String unit,

    @JsonProperty("reason")
    String reason,

    @JsonProperty("notes")
    String notes
) {}
