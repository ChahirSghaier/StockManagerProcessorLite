package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockAvailabilityResponse {

    @JsonProperty("produitId")
    private String produitId;

    @JsonProperty("baseUnit")
    private String baseUnit;

    @JsonProperty("baseUnitLabel")
    private String baseUnitLabel;

    @JsonProperty("quantityInBase")
    private BigDecimal quantityInBase;

    @JsonProperty("localisation")
    private String localisation;

    @JsonProperty("views")
    private List<UnitStockViewResponse> views;

    @JsonProperty("displaySummary")
    private String displaySummary;
}
