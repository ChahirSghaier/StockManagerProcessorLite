package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * Request ajuster stock
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AdjustStockRequest {
    @JsonProperty("produitId")
    private String produitId;

    @JsonProperty("unite")
    @NotBlank(message = "Unite est obligatoire")
    private String unite;

    @JsonProperty("quantiteDelta")
    @JsonAlias("quantiteActuelle")
    private BigDecimal quantiteDelta;

    @JsonProperty("quantiteTransfert")
    @JsonAlias({"transferQuantity", "quantiteTransfer"})
    @Positive(message = "Quantite transfert doit etre > 0")
    private BigDecimal quantiteTransfert;

    @JsonProperty("quantiteMin")
    @PositiveOrZero(message = "Quantite min doit etre positive")
    private BigDecimal quantiteMin;

    @JsonProperty("quantiteMax")
    @PositiveOrZero(message = "Quantite max doit etre positive")
    private BigDecimal quantiteMax;

    @JsonProperty("localisation")
    private String localisation;

    @JsonProperty("destination")
    @JsonAlias({"localisationDestination", "destinationLocalisation"})
    private String destination;

    @JsonProperty("operationType")
    @JsonAlias("type")
    private String operationType;

    @JsonProperty("notes")
    private String notes;
    @AssertTrue(message = "quantiteMin doit etre inferieure ou egale a quantiteMax")
    @JsonIgnore
    public boolean isThresholdRangeValid() {
        if (quantiteMin == null || quantiteMax == null) {
            return true;
        }
        return quantiteMin.compareTo(quantiteMax) <= 0;
    }
}
