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
public class DailyReportDTO {
    private String date;
    private double revenueTtc;
    private double revenueHt;
    private double vatAmount;
    private double grossProfitHt;
    private int invoiceCount;
    private int paidInvoiceCount;
    private double paymentRate;
    private double averageTicketTtc;
    private double stockValueTtc;
    private int activeProductCount;
    private List<TopProductLine> topProducts;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TopProductLine {
        private String productId;
        private String productName;
        private double qtySold;
        private double revenueTtc;
        private double grossProfitHt;
    }
}
