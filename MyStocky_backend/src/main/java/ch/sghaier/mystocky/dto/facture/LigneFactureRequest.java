package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LigneFactureRequest {

    /** Persistent identity supplied by the client; ownership is validated in B2.1c. */
    private Long lineId;
    private String produitId;
    private String serviceId;
    private Boolean horsStock = false;
    private Boolean prixTtcSaisi;

    @NotBlank(message = "Nom produit obligatoire")
    private String nomProduit;

    @NotNull(message = "Quantite obligatoire")
    @Positive(message = "Quantite doit etre positive")
    private Double quantite;
    private String unite;
    private String localisation;

    @NotNull(message = "Prix unitaire obligatoire")
    @PositiveOrZero(message = "Prix unitaire doit etre positif")
    private BigDecimal prixUnitaire;

    @PositiveOrZero(message = "Sous total doit etre positif")
    private BigDecimal sousTotal;

    private String sourcePurchaseInvoiceId;

    @Valid
    private NouveauProduitFactureRequest nouveauProduit;
}
