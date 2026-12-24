package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductUnitHierarchyResponse {

    @JsonProperty("baseUnit")
    private String baseUnit;

    @JsonProperty("baseUnitLabel")
    private String baseUnitLabel;

    @JsonProperty("rules")
    private List<UnitConversionRuleResponse> rules;

    @JsonProperty("availableUnits")
    private List<String> availableUnits;

    @JsonProperty("salePrices")
    private Map<String, BigDecimal> salePrices;

    @JsonProperty("purchasePrices")
    private Map<String, BigDecimal> purchasePrices;

    @JsonProperty("unitPricingSchemaVersion")
    private Integer unitPricingSchemaVersion;

    @JsonProperty("currencyCode")
    private String currencyCode;

    @JsonProperty("salePriceMoneyByUnit")
    private Map<String, MoneyV2PriceDto> salePriceMoneyByUnit;

    @JsonProperty("purchasePriceMoneyByUnit")
    private Map<String, MoneyV2PriceDto> purchasePriceMoneyByUnit;

    @JsonProperty("purchasePricesStatus")
    private String purchasePricesStatus;

    @JsonProperty("conditioningSummary")
    private List<String> conditioningSummary;

    @JsonProperty("salesAllowedUnits")
    private List<String> salesAllowedUnits;

    @JsonProperty("defaultSaleUnit")
    private String defaultSaleUnit;
}
