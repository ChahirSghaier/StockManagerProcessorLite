package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProduitResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("id")
    private String id;

    @JsonProperty("sku")
    private String sku;

    @JsonProperty("nom")
    private String nom;

    @JsonProperty("description")
    private String description;

    @JsonProperty("categorie")
    private String categorie;

    @JsonProperty("categorieId")
    private String categorieId;

    @JsonProperty("pricing")
    private PricingInfoResponse pricing;

    @JsonProperty("stock")
    private Map<String, StockInfoResponse> stock;

    @JsonProperty("images")
    private List<String> images;

    @JsonProperty("codeBarres")
    private String codeBarres;

    @JsonProperty("qrCode")
    private String qrCode;

    @JsonProperty("attributs")
    private Map<String, Object> attributs;

    @JsonProperty("actif")
    private Boolean actif;

    @JsonProperty("statut")
    private String statut;

    @JsonProperty("stockTotal")
    private Double stockTotal;

    @JsonProperty("valeurStock")
    private BigDecimal valeurStock;

    @JsonProperty("valeurCommerciale")
    private BigDecimal valeurCommerciale;

    @JsonProperty("margePercentage")
    private Double margePercentage;

    @JsonProperty("purchaseReferences")
    private List<CommercialUnitPriceResponse> purchaseReferences;

    @JsonProperty("saleReferences")
    private List<CommercialUnitPriceResponse> saleReferences;

    @JsonProperty("conditioningSummary")
    private List<String> conditioningSummary;

    @JsonProperty("unitHierarchy")
    private ProductUnitHierarchyResponse unitHierarchy;

    @JsonProperty("taxCode")
    private String taxCode;

    @JsonProperty("taxName")
    private String taxName;

    @JsonProperty("dateCreation")
    private LocalDateTime dateCreation;

    @JsonProperty("dateModification")
    private LocalDateTime dateModification;
}

