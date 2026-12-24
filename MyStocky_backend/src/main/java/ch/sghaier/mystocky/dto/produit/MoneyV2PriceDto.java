package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** Money v2 wire value. Minor units are decimal text to preserve signed int64 exactly in JavaScript. */
public record MoneyV2PriceDto(
        @JsonDeserialize(using = StrictJsonStringDeserializer.class)
        @NotBlank @Pattern(regexp = "(0|-?[1-9][0-9]*)") String amountMinor,
        @NotBlank @Pattern(regexp = "[A-Za-z]{3}") String currencyCode,
        @NotNull @Min(0) @Max(6) Integer currencyScale,
        @NotBlank String priceBasis,
        @NotBlank String scalePolicyVersion
) {
}
