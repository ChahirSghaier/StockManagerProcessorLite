package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UnitConversionRuleRequest {

    @NotBlank(message = "fromUnit obligatoire")
    @JsonProperty("fromUnit")
    private String fromUnit;

    @NotBlank(message = "toUnit obligatoire")
    @JsonProperty("toUnit")
    private String toUnit;

    @NotNull(message = "factor obligatoire")
    @Positive(message = "factor doit etre positif")
    @JsonProperty("factor")
    private BigDecimal factor;
}
