package ch.sghaier.mystocky.dto.facture;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NouveauProduitFactureRequest {

    private String sku;

    @NotBlank(message = "Nom du nouveau produit obligatoire")
    private String nom;

    @NotBlank(message = "Categorie du nouveau produit obligatoire")
    private String categorieId;

    private String description;

    private String codeBarres;

    private String uniteStockBase;

    @PositiveOrZero(message = "Quantite min doit etre positive")
    private BigDecimal quantiteMin;

    @PositiveOrZero(message = "Quantite max doit etre positive")
    private BigDecimal quantiteMax;

    @PositiveOrZero(message = "Prix vente doit etre positif")
    private BigDecimal prixVente;

    private String devise;

    private Boolean tvaInclusePrixAchat;

    private Boolean tvaApplicable;

    @PositiveOrZero(message = "Taux TVA doit etre positif")
    private BigDecimal tauxTva;

    private Map<String, Object> attributs;
}
