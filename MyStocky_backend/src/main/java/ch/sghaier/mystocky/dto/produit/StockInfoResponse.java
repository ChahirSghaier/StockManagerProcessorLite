package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockInfoResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("unite")
    private String unite;

    @JsonProperty("quantiteActuelle")
    private BigDecimal quantiteActuelle;

    @JsonProperty("quantiteMin")
    private BigDecimal quantiteMin;

    @JsonProperty("quantiteMax")
    private BigDecimal quantiteMax;

    @JsonProperty("pourcentageStock")
    private BigDecimal pourcentageStock;

    @JsonProperty("statut")
    private String statut; // EN_STOCK, BAS, RUPTURE

    @JsonProperty("localisation")
    private String localisation;

    @JsonProperty("quantitesParLocalisation")
    private Map<String, BigDecimal> quantitesParLocalisation;

    @JsonProperty("lastUpdate")
    private LocalDateTime lastUpdate;
}
