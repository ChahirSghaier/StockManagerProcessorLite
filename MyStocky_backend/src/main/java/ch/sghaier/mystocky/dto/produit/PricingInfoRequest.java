package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * Request modifier prix
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PricingInfoRequest {
    @JsonProperty("produitId")
    private String produitId;

    @JsonProperty("prixAchat")
    @PositiveOrZero(message = "Prix achat doit etre positif")
    private BigDecimal prixAchat;

    @JsonProperty("prixVente")
    @PositiveOrZero(message = "Prix vente doit etre positif")
    private BigDecimal prixVente;

    @JsonProperty("devise")
    private String devise;

    @JsonProperty("tvaInclusePrixAchat")
    private Boolean tvaInclusePrixAchat;

    @JsonProperty("tvaApplicable")
    private Boolean tvaApplicable;

    @JsonProperty("tauxTva")
    private BigDecimal tauxTva;

    @JsonProperty("motif")
    private String motif; // Raison changement prix
}
