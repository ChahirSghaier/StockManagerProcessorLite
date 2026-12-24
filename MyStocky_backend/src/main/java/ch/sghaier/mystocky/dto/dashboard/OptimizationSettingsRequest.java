package ch.sghaier.mystocky.dto.dashboard;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OptimizationSettingsRequest {

    @DecimalMin(value = "0.0", inclusive = false)
    @DecimalMax(value = "1.0", inclusive = true)
    private Double demandWeightM0;

    @DecimalMin(value = "0.0", inclusive = false)
    @DecimalMax(value = "1.0", inclusive = true)
    private Double demandWeightM1;

    @DecimalMin(value = "0.0", inclusive = false)
    @DecimalMax(value = "1.0", inclusive = true)
    private Double demandWeightM2;

    @DecimalMin(value = "0.1", inclusive = true)
    @DecimalMax(value = "5.0", inclusive = true)
    private Double demandSafetyFactor;

    @DecimalMin(value = "0.1", inclusive = true)
    @DecimalMax(value = "2.0", inclusive = true)
    private Double operationalCapacityFactor;

    @DecimalMin(value = "0.1", inclusive = true)
    @DecimalMax(value = "2.0", inclusive = true)
    private Double procurementBudgetFactor;

    @DecimalMin(value = "0.1", inclusive = true)
    @DecimalMax(value = "1.0", inclusive = true)
    private Double categoryCapacityFactor;

    @Min(50)
    private Integer maxOptimizationIterations;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementAmountScoreCap;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "10.0", inclusive = true)
    private Double settlementOverdueScorePerDay;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementOverdueScoreCap;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementStatusEnAttenteScore;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementStatusPartiallyPaidScore;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementStatusValidatedScore;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementStatusOtherScore;

    @DecimalMin(value = "0.0", inclusive = true)
    @DecimalMax(value = "100.0", inclusive = true)
    private Double settlementMissingDocumentPenalty;

    @Min(0)
    @Max(100)
    private Integer settlementThresholdCritique;

    @Min(0)
    @Max(100)
    private Integer settlementThresholdHaute;

    @Min(0)
    @Max(100)
    private Integer settlementThresholdMoyenne;
}
