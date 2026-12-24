package ch.sghaier.mystocky.dto.pos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AgentDailySessionResponse {
    private String id;
    private String agentId;
    private String agentName;
    private String siteId;
    private LocalDate sessionDate;
    private String status;
    private String presenceStatus;
    private Boolean autoClosed;
    private LocalDateTime preparedAt;
    private LocalDateTime expectedOpenAt;
    private LocalDateTime expectedCloseAt;
    private LocalDateTime openedAt;
    private LocalDateTime closedAt;
    private int salesInvoiceCount;
    private int paymentCount;
    private BigDecimal totalRevenue;
    private int returnCount;
    private int stockTransferCount;
    private BigDecimal totalSalesAmount;
    private BigDecimal totalReturnAmount;
    private int refundCount;
    private BigDecimal totalRefundAmount;
    private BigDecimal remainingToCollect;
    private Long durationMinutes;
    private LocalDateTime firstActivityAt;
    private LocalDateTime lastActivityAt;
    private String closeNote;
    private String linkedCashSessionId;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
