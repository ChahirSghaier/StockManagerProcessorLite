package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "dashboard_optimization_settings")
public class DashboardOptimizationSettingsJpa {

    public static final String DEFAULT_ID = "default";

    @Id
    private String id;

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

    public DashboardOptimizationSettingsJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public Double getDemandWeightM0() { return demandWeightM0; }
    public void setDemandWeightM0(Double v) { this.demandWeightM0 = v; }
    public Double getDemandWeightM1() { return demandWeightM1; }
    public void setDemandWeightM1(Double v) { this.demandWeightM1 = v; }
    public Double getDemandWeightM2() { return demandWeightM2; }
    public void setDemandWeightM2(Double v) { this.demandWeightM2 = v; }
    public Double getDemandSafetyFactor() { return demandSafetyFactor; }
    public void setDemandSafetyFactor(Double v) { this.demandSafetyFactor = v; }
    public Double getOperationalCapacityFactor() { return operationalCapacityFactor; }
    public void setOperationalCapacityFactor(Double v) { this.operationalCapacityFactor = v; }
    public Double getProcurementBudgetFactor() { return procurementBudgetFactor; }
    public void setProcurementBudgetFactor(Double v) { this.procurementBudgetFactor = v; }
    public Double getCategoryCapacityFactor() { return categoryCapacityFactor; }
    public void setCategoryCapacityFactor(Double v) { this.categoryCapacityFactor = v; }
    public Integer getMaxOptimizationIterations() { return maxOptimizationIterations; }
    public void setMaxOptimizationIterations(Integer v) { this.maxOptimizationIterations = v; }
    public Double getSettlementAmountScoreCap() { return settlementAmountScoreCap; }
    public void setSettlementAmountScoreCap(Double v) { this.settlementAmountScoreCap = v; }
    public Double getSettlementOverdueScorePerDay() { return settlementOverdueScorePerDay; }
    public void setSettlementOverdueScorePerDay(Double v) { this.settlementOverdueScorePerDay = v; }
    public Double getSettlementOverdueScoreCap() { return settlementOverdueScoreCap; }
    public void setSettlementOverdueScoreCap(Double v) { this.settlementOverdueScoreCap = v; }
    public Double getSettlementStatusEnAttenteScore() { return settlementStatusEnAttenteScore; }
    public void setSettlementStatusEnAttenteScore(Double v) { this.settlementStatusEnAttenteScore = v; }
    public Double getSettlementStatusPartiallyPaidScore() { return settlementStatusPartiallyPaidScore; }
    public void setSettlementStatusPartiallyPaidScore(Double v) { this.settlementStatusPartiallyPaidScore = v; }
    public Double getSettlementStatusValidatedScore() { return settlementStatusValidatedScore; }
    public void setSettlementStatusValidatedScore(Double v) { this.settlementStatusValidatedScore = v; }
    public Double getSettlementStatusOtherScore() { return settlementStatusOtherScore; }
    public void setSettlementStatusOtherScore(Double v) { this.settlementStatusOtherScore = v; }
    public Double getSettlementMissingDocumentPenalty() { return settlementMissingDocumentPenalty; }
    public void setSettlementMissingDocumentPenalty(Double v) { this.settlementMissingDocumentPenalty = v; }
    public Integer getSettlementThresholdCritique() { return settlementThresholdCritique; }
    public void setSettlementThresholdCritique(Integer v) { this.settlementThresholdCritique = v; }
    public Integer getSettlementThresholdHaute() { return settlementThresholdHaute; }
    public void setSettlementThresholdHaute(Integer v) { this.settlementThresholdHaute = v; }
    public Integer getSettlementThresholdMoyenne() { return settlementThresholdMoyenne; }
    public void setSettlementThresholdMoyenne(Integer v) { this.settlementThresholdMoyenne = v; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime v) { this.updatedAt = v; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String v) { this.updatedBy = v; }
}
