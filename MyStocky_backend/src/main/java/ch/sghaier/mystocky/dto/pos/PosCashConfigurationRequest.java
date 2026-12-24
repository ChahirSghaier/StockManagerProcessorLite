package ch.sghaier.mystocky.dto.pos;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashConfigurationRequest {
    private Boolean requireOpenSessionForCashPayment;
    private Boolean requireAdminApprovalToOpenSession;

    @DecimalMin(value = "0.00")
    private BigDecimal defaultOpeningCash;

    private Boolean allowNegativeVariance;

    @DecimalMin(value = "0.00")
    private BigDecimal maxAllowedVariance;

    private Boolean autoSyncEnabled;

    @Min(15)
    @Max(3600)
    private Integer syncIntervalSeconds;

    private Boolean autoApproveCashSession;

    @DecimalMin(value = "0.00")
    private BigDecimal defaultOpeningAmount;

    private Boolean printerEnabled;

    @Size(max = 160)
    private String printerHost;

    @Min(1)
    @Max(65535)
    private Integer printerPort;

    @Min(58)
    @Max(112)
    private Integer printerPaperWidthMm;

    @Size(max = 8)
    private String currency;
}
