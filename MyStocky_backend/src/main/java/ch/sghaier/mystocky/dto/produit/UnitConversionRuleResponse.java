package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UnitConversionRuleResponse {

    @JsonProperty("fromUnit")
    private String fromUnit;

    @JsonProperty("fromUnitLabel")
    private String fromUnitLabel;

    @JsonProperty("toUnit")
    private String toUnit;

    @JsonProperty("toUnitLabel")
    private String toUnitLabel;

    @JsonProperty("factor")
    private BigDecimal factor;

    @JsonProperty("factorToBase")
    private BigDecimal factorToBase;
}
