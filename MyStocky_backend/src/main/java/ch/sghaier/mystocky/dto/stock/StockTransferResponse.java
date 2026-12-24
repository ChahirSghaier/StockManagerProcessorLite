package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;

public record StockTransferResponse(
    @JsonProperty("success")
    boolean success,

    @JsonProperty("requestId")
    String requestId,

    @JsonProperty("transferId")
    String transferId,

    @JsonProperty("outMovementId")
    String outMovementId,

    @JsonProperty("inMovementId")
    String inMovementId,

    @JsonProperty("productId")
    String productId,

    @JsonProperty("sourceLocation")
    String sourceLocation,

    @JsonProperty("destinationLocation")
    String destinationLocation,

    @JsonProperty("quantity")
    double quantity,

    @JsonProperty("unit")
    String unit,

    @JsonProperty("sourceBalanceBefore")
    double sourceBalanceBefore,

    @JsonProperty("sourceBalanceAfter")
    double sourceBalanceAfter,

    @JsonProperty("destBalanceBefore")
    double destBalanceBefore,

    @JsonProperty("destBalanceAfter")
    double destBalanceAfter,

    @JsonProperty("timestamp")
    String timestamp,

    @JsonProperty("executedBy")
    String executedBy,

    @JsonProperty("intentLogId")
    String intentLogId
) {}
