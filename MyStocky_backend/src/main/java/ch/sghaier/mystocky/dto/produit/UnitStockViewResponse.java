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
public class UnitStockViewResponse {

    @JsonProperty("unit")
    private String unit;

    @JsonProperty("label")
    private String label;

    @JsonProperty("quantity")
    private BigDecimal quantity;

    @JsonProperty("factorToBase")
    private BigDecimal factorToBase;
}
