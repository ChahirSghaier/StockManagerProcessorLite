package ch.sghaier.mystocky.dto.pos;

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
public class AgentDailySessionEventResponse {
    private String id;
    private String sessionId;
    private String agentId;
    private String eventType;
    private String entityType;
    private String entityId;
    private String label;
    private String details;
    private BigDecimal amount;
    private LocalDateTime timestamp;
}
