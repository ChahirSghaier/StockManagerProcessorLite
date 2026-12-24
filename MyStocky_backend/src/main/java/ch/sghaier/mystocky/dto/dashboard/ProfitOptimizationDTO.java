package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProfitOptimizationDTO {
    private String demandEstimationMethod;
    private String optimizationModel;
    private String solverUsed;
    private BigDecimal operationalCapacity;
    private BigDecimal capacityUsed;
    private BigDecimal procurementBudget;
    private BigDecimal budgetUsed;
    private BigDecimal maxExpectedProfit;
    private List<OptimizationLineDTO> recommendedMix;
    private List<ConstraintDiagnosticDTO> constraintDiagnostics;
    private List<String> assumptions;
}
