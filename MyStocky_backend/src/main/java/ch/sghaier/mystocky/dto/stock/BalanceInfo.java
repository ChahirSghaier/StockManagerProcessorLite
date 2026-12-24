package ch.sghaier.mystocky.dto.stock;

import com.fasterxml.jackson.annotation.JsonProperty;

public record BalanceInfo(
    @JsonProperty("previousBalance")
    double previousBalance,

    @JsonProperty("newBalance")
    double newBalance,

    @JsonProperty("version")
    long version
) {}
