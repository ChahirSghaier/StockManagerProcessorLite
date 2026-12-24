package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;

public record MovementHistory(
    @JsonProperty("movementId")
    String movementId,

    @JsonProperty("productId")
    String productId,

    @JsonProperty("locationCode")
    String locationCode,

    @JsonProperty("type")
    String type,

    @JsonProperty("quantity")
    double quantity,

    @JsonProperty("unit")
    String unit,

    @JsonProperty("balanceBefore")
    double balanceBefore,

    @JsonProperty("balanceAfter")
    double balanceAfter,

    @JsonProperty("reason")
    String reason,

    @JsonProperty("reference")
    String reference,

    @JsonProperty("notes")
    String notes,

    @JsonProperty("timestamp")
    String timestamp,

    @JsonProperty("executedBy")
    String executedBy
) {}
