package ch.sghaier.mystocky.dto.pos;

import ch.sghaier.mystocky.dto.PagedResponse;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AgentDailySessionDetailResponse {
    private AgentDailySessionResponse session;
    private PagedResponse<AgentSessionInvoiceItem> invoices;
    private PagedResponse<AgentSessionPaymentItem> payments;
    private PagedResponse<AgentSessionReturnItem> returns;
    private PagedResponse<AgentDailySessionEventResponse> activity;
    private LocalDateTime firstActivityAt;
    private LocalDateTime lastActivityAt;
    private Long durationMinutes;
    private BigDecimal totalSold;
    private BigDecimal totalCollected;
    private BigDecimal remainingToCollect;
}
