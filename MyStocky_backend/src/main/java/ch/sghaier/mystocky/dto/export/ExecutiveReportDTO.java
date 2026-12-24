package ch.sghaier.mystocky.dto.export;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExecutiveReportDTO {
    private String date;
    private GlobalSummary global;
    private List<AgentSummary> topAgents;
    private List<ProductSummary> topProducts;
    private List<CashAnomaly> cashAnomalies;
    private StockAlertSummary stockAlerts;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class GlobalSummary {
        private double revenueTtc;
        private double revenueHt;
        private double grossProfitHt;
        private double marginRate;
        private int invoiceCount;
        private int paidInvoiceCount;
        private double paymentRate;
        private int activeAgentCount;
        private int shortageCount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AgentSummary {
        private String agentId;
        private String agentName;
        private double revenueTtc;
        private double grossProfitHt;
        private double marginRate;
        private double cashDifference;
        private String cashStatus;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProductSummary {
        private String productId;
        private String productName;
        private double qtySold;
        private double revenueTtc;
        private double grossProfitHt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CashAnomaly {
        private String agentId;
        private String agentName;
        private double expectedCash;
        private double declaredCash;
        private double difference;
        private String cashStatus;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StockAlertSummary {
        private int lowStockCount;
        private int deadStockCount;
        private double stockValueTtc;
    }
}
