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
public class UnitConversionAuditResponse {

    @JsonProperty("uniteSaisie")
    private String uniteSaisie;

    @JsonProperty("quantiteSaisie")
    private BigDecimal quantiteSaisie;

    @JsonProperty("uniteStock")
    private String uniteStock;

    @JsonProperty("quantiteConvertie")
    private BigDecimal quantiteConvertie;

    @JsonProperty("equivalenceLabel")
    private String equivalenceLabel;
}
