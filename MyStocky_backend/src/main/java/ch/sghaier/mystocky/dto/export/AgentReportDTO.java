package ch.sghaier.mystocky.dto.export;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AgentReportDTO {
    private String agentId;
    private String agentName;
    private String date;
    private double revenueTtc;
    private double revenueHt;
    private double vatAmount;
    private double grossProfitHt;
    private double marginRate;
    private int invoiceCount;
    private int paidInvoiceCount;
    private double paymentRate;
    private double averageTicketTtc;
    private double productSoldQty;
    private int returnCount;
    private double expectedCash;
    private double declaredCash;
    private double cashDifference;
    private String cashStatus;
    private String sessionOpenedAt;
    private String sessionClosedAt;
    private long durationMinutes;
    private boolean autoClosed;
}
