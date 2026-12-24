package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PricingInfoResponse implements Serializable {
    private static final long serialVersionUID = 1L;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("prixAchat")
    private BigDecimal prixAchat;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("prixAchatHt")
    private BigDecimal prixAchatHt;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("prixVente")
    private BigDecimal prixVente;

    @JsonProperty("prixVenteTaxe")
    private BigDecimal prixVenteTaxe;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("marge")
    private BigDecimal marge;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("margePercentage")
    private Double margePercentage;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("tvaInclusePrixAchat")
    private Boolean tvaInclusePrixAchat;

    @JsonProperty("tvaApplicable")
    private Boolean tvaApplicable;

    @JsonProperty("tauxTva")
    private BigDecimal tauxTva;

    @JsonProperty("taxCode")
    private String taxCode;

    @JsonProperty("taxName")
    private String taxName;

    @JsonProperty("devise")
    private String devise;

    @JsonProperty("dateLastUpdate")
    private LocalDateTime dateLastUpdate;

    @JsonProperty("pricingSchemaVersion")
    private Integer pricingSchemaVersion;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("purchaseAgentTtc")
    private MoneyV2PriceDto purchaseAgentTtc;

    @JsonProperty("purchaseAgentTtcStatus")
    private String purchaseAgentTtcStatus;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("purchaseTaxProjection")
    private MoneyV2PricingResponse.PurchaseTaxProjection purchaseTaxProjection;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("purchaseReferenceHt")
    private MoneyV2PriceDto purchaseReferenceHt;

    @JsonProperty("saleReferenceTtc")
    private MoneyV2PriceDto saleReferenceTtc;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonProperty("historicalLegacy")
    private MoneyV2PricingResponse.HistoricalPricingSnapshot historicalLegacy;
}
