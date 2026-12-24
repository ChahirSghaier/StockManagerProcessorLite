package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.util.List;

/**
 * Response liste produits paginee
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProduitListResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("id")
    private String id;

    @JsonProperty("sku")
    private String sku;

    @JsonProperty("nom")
    private String nom;

    @JsonProperty("categorie")
    private String categorie;

    @JsonProperty("categorieId")
    private String categorieId;

    @JsonProperty("prixVente")
    private BigDecimal prixVente;

    @JsonProperty("pricing")
    private PricingInfoResponse pricing;

    @JsonProperty("stockTotal")
    private Double stockTotal;

    @JsonProperty("statut")
    private String statut;

    @JsonProperty("valeurStock")
    private BigDecimal valeurStock;

    @JsonProperty("valeurCommerciale")
    private BigDecimal valeurCommerciale;

    @JsonProperty("actif")
    private Boolean actif;

    @JsonProperty("codeBarres")
    private String codeBarres;

    @JsonProperty("images")
    private List<String> images;
}
