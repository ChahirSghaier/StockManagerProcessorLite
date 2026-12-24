package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceProductContextResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonProperty("id")
    private String id;

    @JsonProperty("sku")
    private String sku;

    @JsonProperty("nom")
    private String nom;

    @JsonProperty("description")
    private String description;

    @JsonProperty("codeBarres")
    private String codeBarres;

    @JsonProperty("categorie")
    private String categorie;

    @JsonProperty("categorieId")
    private String categorieId;

    @JsonProperty("pricing")
    private PricingInfoResponse pricing;

    @JsonProperty("stock")
    private Map<String, StockInfoResponse> stock;

    @JsonProperty("stockTotal")
    private Double stockTotal;

    @JsonProperty("unitHierarchy")
    private ProductUnitHierarchyResponse unitHierarchy;

    @JsonProperty("images")
    private List<String> images;

    @JsonProperty("statut")
    private String statut;

    @JsonProperty("actif")
    private Boolean actif;

    @JsonProperty("conditioningSummary")
    private List<String> conditioningSummary;

    @JsonProperty("saleReferences")
    private List<CommercialUnitPriceResponse> saleReferences;

    @JsonProperty("purchaseReferences")
    private List<CommercialUnitPriceResponse> purchaseReferences;

    @JsonProperty("availableLocations")
    private List<LocationStockInfo> availableLocations;

    @JsonProperty("defaultLocation")
    private String defaultLocation;

    @JsonProperty("taxCode")
    private String taxCode;

    @JsonProperty("taxName")
    private String taxName;
}
