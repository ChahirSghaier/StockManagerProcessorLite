package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record StockHistoryResponse(
    @JsonProperty("success")
    boolean success,

    @JsonProperty("total")
    int total,

    @JsonProperty("limit")
    int limit,

    @JsonProperty("offset")
    int offset,

    @JsonProperty("movements")
    List<MovementHistory> movements
) {}
