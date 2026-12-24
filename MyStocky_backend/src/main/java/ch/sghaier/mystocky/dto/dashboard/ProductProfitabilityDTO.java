package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductProfitabilityDTO {
    private String productId;
    private String productName;
    private String productReference;
    private String categoryName;
    
    // Profitability metrics
    private BigDecimal totalMarginGenerated;
    private Double marginRatePercent;
    private Integer salesCount;
    private Integer purchaseCount;
    private BigDecimal totalSoldQuantity;
    private BigDecimal totalPurchasedQuantity;
    
    // Rotation metrics
    private Double rotationSpeed; // units sold per day
    private Double averageDaysBetweenPurchaseAndSale; // in days
    private Double turnoverRate; // how quickly stock turns over
    
    // Revenue contribution
    private BigDecimal totalRevenue;
    private Double revenueContributionPercent; // % of total CA
    
    // Ranking score (composite)
    private Double profitabilityScore;
    private Integer rank;
}
