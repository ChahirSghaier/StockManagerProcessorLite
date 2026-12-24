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
public class StatisticsDTO {
    private Integer totalProducts;
    private BigDecimal totalStockValue;
    private Integer pendingInvoices;

    // Backward compatible field: equivalent to monthlySalesRevenue
    private BigDecimal monthlyRevenue;

    private Integer salesInvoicesCount;
    private Integer purchaseInvoicesCount;
    private BigDecimal monthlySalesRevenue;
    private BigDecimal monthlyPurchases;
    private BigDecimal monthlyGrossProfit;
    private BigDecimal monthlyNetCashFlow;
}
