package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OptimizationSettingsResponse {
    private Double demandWeightM0;
    private Double demandWeightM1;
    private Double demandWeightM2;

    private Double demandSafetyFactor;
    private Double operationalCapacityFactor;
    private Double procurementBudgetFactor;
    private Double categoryCapacityFactor;

    private Integer maxOptimizationIterations;

    private Double settlementAmountScoreCap;
    private Double settlementOverdueScorePerDay;
    private Double settlementOverdueScoreCap;
    private Double settlementStatusEnAttenteScore;
    private Double settlementStatusPartiallyPaidScore;
    private Double settlementStatusValidatedScore;
    private Double settlementStatusOtherScore;
    private Double settlementMissingDocumentPenalty;

    private Integer settlementThresholdCritique;
    private Integer settlementThresholdHaute;
    private Integer settlementThresholdMoyenne;

    private LocalDateTime updatedAt;
    private String updatedBy;
}
