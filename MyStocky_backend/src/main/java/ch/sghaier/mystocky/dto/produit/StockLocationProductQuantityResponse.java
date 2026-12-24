package ch.sghaier.mystocky.dto.produit;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class StockLocationProductQuantityResponse {
    private String locationCode;
    private String locationLabel;
    private String productId;
    private String sku;
    private String codeBarres;
    private String productName;
    private String categorieId;
    private String unite;
    private BigDecimal quantity;
    private String baseUnit;
    private BigDecimal quantityInBaseUnit;
    private String quantityDisplay;
    private List<CommercialUnitPriceResponse> purchaseReferences;
    private List<CommercialUnitPriceResponse> saleReferences;
    private List<String> conditioningSummary;
    private LocalDateTime lastUpdate;
}
