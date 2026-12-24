package ch.sghaier.mystocky.dto.produit;

import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * Request créer/modifier produit
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateProduitRequest {
    @JsonProperty("sku")
    @NotBlank(message = "SKU est obligatoire")
    private String sku;

    @JsonProperty("nom")
    @NotBlank(message = "Nom est obligatoire")
    private String nom;

    @JsonProperty("description")
    private String description;

    @JsonProperty("categorieId")
    @NotBlank(message = "Categorie est obligatoire")
    private String categorieId;

    @JsonProperty("prix")
    @NotNull(message = "Pricing est obligatoire")
    @Valid
    private PricingInfoRequest pricingInfo;

    @JsonProperty("stock")
    private Map<String, @Valid AdjustStockRequest> stock; // "kg" -> {...}

    @JsonProperty("codeBarres")
    private String codeBarres;

    @JsonProperty("attributs")
    private Map<String, Object> attributs; // Flexible

    @JsonProperty("taxCode")
    private String taxCode;
}




