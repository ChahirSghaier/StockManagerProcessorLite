package ch.sghaier.mystocky.dto.pos;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CashReconciliationDTO {
    private String sessionId;
    private double expectedCash;
    private double declaredCash;
    private double actualCash;
    private double difference;
    private String cashStatus;
    private CashReconciliationBreakdown breakdown;
    private boolean adminVerified;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CashReconciliationBreakdown {
        private double openingCash;
        private double salesCash;
        private double refunds;
        private double withdrawals;
        private double deposits;
    }
}
