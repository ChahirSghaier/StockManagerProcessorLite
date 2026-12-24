package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;

public record StockExitResponse(
    @JsonProperty("success")
    boolean success,

    @JsonProperty("requestId")
    String requestId,

    @JsonProperty("movementId")
    String movementId,

    @JsonProperty("productId")
    String productId,

    @JsonProperty("locationCode")
    String locationCode,

    @JsonProperty("quantity")
    double quantity,

    @JsonProperty("unit")
    String unit,

    @JsonProperty("previousBalance")
    double previousBalance,

    @JsonProperty("newBalance")
    double newBalance,

    @JsonProperty("reason")
    String reason,

    @JsonProperty("destinationReference")
    String destinationReference,

    @JsonProperty("balance")
    BalanceInfo balance,

    @JsonProperty("timestamp")
    String timestamp,

    @JsonProperty("executedBy")
    String executedBy,

    @JsonProperty("intentLogId")
    String intentLogId
) {}
