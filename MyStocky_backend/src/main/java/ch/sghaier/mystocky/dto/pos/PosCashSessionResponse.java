package ch.sghaier.mystocky.dto.pos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashSessionResponse {
    private String id;
    private String sessionId;
    private String agentId;
    private String cashRegisterId;
    private String cashRegisterCode;
    private String cashRegisterName;
    private String siteId;
    private String status;
    private LocalDateTime openedAt;
    private LocalDateTime closedAt;
    private BigDecimal openingCash;
    private BigDecimal countedCash;
    private BigDecimal expectedCash;
    private BigDecimal variance;
    private String closeNote;
    private String approvalStatus;
    private String approvalUserId;
    private LocalDateTime approvedAt;
    private LocalDateTime rejectedAt;
    @Builder.Default
    private List<PosCashMovementDto> movements = new ArrayList<>();
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
