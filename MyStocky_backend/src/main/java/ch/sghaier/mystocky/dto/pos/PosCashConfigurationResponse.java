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
public class PosCashConfigurationResponse {
    private Boolean requireOpenSessionForCashPayment;
    private Boolean requireAdminApprovalToOpenSession;
    private BigDecimal defaultOpeningCash;
    private Boolean allowNegativeVariance;
    private BigDecimal maxAllowedVariance;
    private Boolean autoSyncEnabled;
    private Integer syncIntervalSeconds;
    private Boolean autoApproveCashSession;
    private BigDecimal defaultOpeningAmount;
    private Boolean printerEnabled;
    private String printerHost;
    private Integer printerPort;
    private Integer printerPaperWidthMm;
    private String currency;
    private LocalDateTime updatedAt;
    private String updatedBy;
}
