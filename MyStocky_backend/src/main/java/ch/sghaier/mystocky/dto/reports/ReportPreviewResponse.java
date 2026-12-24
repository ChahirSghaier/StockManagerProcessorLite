package ch.sghaier.mystocky.dto.reports;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReportPreviewResponse {

    private SalesPreview sales;
    private ProductsPreview products;
    private AuditPreview audit;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SalesPreview {
        private Integer totalInvoices;
        private BigDecimal totalRevenue;
        private BigDecimal grossProfit;
        private Double grossMarginRate;
        private Integer valuatedInvoicesCount;
        private Integer totalPaidInvoicesCount;
        private Boolean isPartialMargin;
        private BigDecimal revenueHt;
        private BigDecimal revenueTtc;
        private Integer pendingInvoices;
        private BigDecimal averageTicket;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProductsPreview {
        private Integer totalProducts;
        private BigDecimal totalStockValue;
        private Double grossMarginRate;
        private Double stockCoverageDays;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuditPreview {
        private Integer totalEvents;
        private LocalDate periodStart;
        private LocalDate periodEnd;
    }
}
