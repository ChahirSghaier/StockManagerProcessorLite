package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdateProductUnitHierarchyRequest {

    @NotBlank(message = "baseUnit obligatoire")
    @JsonProperty("baseUnit")
    private String baseUnit;

    @Valid
    @JsonProperty("rules")
    private List<UnitConversionRuleRequest> rules;

    @JsonProperty("salePrices")
    @Builder.Default
    private Map<String, BigDecimal> salePrices = new LinkedHashMap<>();

    @JsonProperty("purchasePrices")
    @Builder.Default
    private Map<String, BigDecimal> purchasePrices = new LinkedHashMap<>();

    @JsonProperty("qualifyLegacyPrices")
    private boolean qualifyLegacyPrices;
}
