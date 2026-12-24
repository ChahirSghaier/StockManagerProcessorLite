package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaDashboardOptimizationSettingsRepository;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsRequest;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Transactional
public class DashboardOptimizationSettingsService {

    private static final double DEFAULT_WEIGHT_M0 = 0.50d;
    private static final double DEFAULT_WEIGHT_M1 = 0.30d;
    private static final double DEFAULT_WEIGHT_M2 = 0.20d;
    private static final double DEFAULT_DEMAND_SAFETY_FACTOR = 1.15d;
    private static final double DEFAULT_OPERATIONAL_CAPACITY_FACTOR = 0.85d;
    private static final double DEFAULT_PROCUREMENT_BUDGET_FACTOR = 0.85d;
    private static final double DEFAULT_CATEGORY_CAPACITY_FACTOR = 0.75d;
    private static final int DEFAULT_MAX_OPTIMIZATION_ITERATIONS = 1500;

    private static final double DEFAULT_SETTLEMENT_AMOUNT_SCORE_CAP = 34d;
    private static final double DEFAULT_SETTLEMENT_OVERDUE_SCORE_PER_DAY = 2.4d;
    private static final double DEFAULT_SETTLEMENT_OVERDUE_SCORE_CAP = 36d;
    private static final double DEFAULT_SETTLEMENT_STATUS_EN_ATTENTE_SCORE = 24d;
    private static final double DEFAULT_SETTLEMENT_STATUS_PARTIALLY_PAID_SCORE = 18d;
    private static final double DEFAULT_SETTLEMENT_STATUS_VALIDATED_SCORE = 14d;
    private static final double DEFAULT_SETTLEMENT_STATUS_OTHER_SCORE = 8d;
    private static final double DEFAULT_SETTLEMENT_MISSING_DOCUMENT_PENALTY = 8d;
    private static final int DEFAULT_SETTLEMENT_THRESHOLD_CRITIQUE = 75;
    private static final int DEFAULT_SETTLEMENT_THRESHOLD_HAUTE = 55;
    private static final int DEFAULT_SETTLEMENT_THRESHOLD_MOYENNE = 35;

    private final JpaDashboardOptimizationSettingsRepository repository;

    @Transactional(readOnly = true)
    public DashboardOptimizationSettingsJpa getOrCreateDefault() {
        return repository.findById(DashboardOptimizationSettingsJpa.DEFAULT_ID)
                .orElseGet(() -> repository.save(defaultSettings("system")));
    }

    @Transactional(readOnly = true)
    public OptimizationSettingsResponse getCurrent() {
        DashboardOptimizationSettingsJpa settings = getOrCreateDefault();
        return toResponse(settings);
    }

    public OptimizationSettingsResponse update(OptimizationSettingsRequest request, String userId) {
        DashboardOptimizationSettingsJpa settings = getOrCreateDefault();

        settings.setDemandWeightM0(resolveDouble(request.getDemandWeightM0(), settings.getDemandWeightM0(), DEFAULT_WEIGHT_M0, 0.01d, 1d));
        settings.setDemandWeightM1(resolveDouble(request.getDemandWeightM1(), settings.getDemandWeightM1(), DEFAULT_WEIGHT_M1, 0.01d, 1d));
        settings.setDemandWeightM2(resolveDouble(request.getDemandWeightM2(), settings.getDemandWeightM2(), DEFAULT_WEIGHT_M2, 0.01d, 1d));
        settings.setDemandSafetyFactor(resolveDouble(request.getDemandSafetyFactor(), settings.getDemandSafetyFactor(), DEFAULT_DEMAND_SAFETY_FACTOR, 0.1d, 5d));
        settings.setOperationalCapacityFactor(resolveDouble(request.getOperationalCapacityFactor(), settings.getOperationalCapacityFactor(), DEFAULT_OPERATIONAL_CAPACITY_FACTOR, 0.1d, 2d));
        settings.setProcurementBudgetFactor(resolveDouble(request.getProcurementBudgetFactor(), settings.getProcurementBudgetFactor(), DEFAULT_PROCUREMENT_BUDGET_FACTOR, 0.1d, 2d));
        settings.setCategoryCapacityFactor(resolveDouble(request.getCategoryCapacityFactor(), settings.getCategoryCapacityFactor(), DEFAULT_CATEGORY_CAPACITY_FACTOR, 0.1d, 1d));
        settings.setMaxOptimizationIterations(resolveInt(request.getMaxOptimizationIterations(), settings.getMaxOptimizationIterations(), DEFAULT_MAX_OPTIMIZATION_ITERATIONS, 50, 10_000));

        settings.setSettlementAmountScoreCap(resolveDouble(
                request.getSettlementAmountScoreCap(),
                settings.getSettlementAmountScoreCap(),
                DEFAULT_SETTLEMENT_AMOUNT_SCORE_CAP,
                0d,
                100d
        ));
        settings.setSettlementOverdueScorePerDay(resolveDouble(
                request.getSettlementOverdueScorePerDay(),
                settings.getSettlementOverdueScorePerDay(),
                DEFAULT_SETTLEMENT_OVERDUE_SCORE_PER_DAY,
                0d,
                10d
        ));
        settings.setSettlementOverdueScoreCap(resolveDouble(
                request.getSettlementOverdueScoreCap(),
                settings.getSettlementOverdueScoreCap(),
                DEFAULT_SETTLEMENT_OVERDUE_SCORE_CAP,
                0d,
                100d
        ));
        settings.setSettlementStatusEnAttenteScore(resolveDouble(
                request.getSettlementStatusEnAttenteScore(),
                settings.getSettlementStatusEnAttenteScore(),
                DEFAULT_SETTLEMENT_STATUS_EN_ATTENTE_SCORE,
                0d,
                100d
        ));
        settings.setSettlementStatusPartiallyPaidScore(resolveDouble(
                request.getSettlementStatusPartiallyPaidScore(),
                settings.getSettlementStatusPartiallyPaidScore(),
                DEFAULT_SETTLEMENT_STATUS_PARTIALLY_PAID_SCORE,
                0d,
                100d
        ));
        settings.setSettlementStatusValidatedScore(resolveDouble(
                request.getSettlementStatusValidatedScore(),
                settings.getSettlementStatusValidatedScore(),
                DEFAULT_SETTLEMENT_STATUS_VALIDATED_SCORE,
                0d,
                100d
        ));
        settings.setSettlementStatusOtherScore(resolveDouble(
                request.getSettlementStatusOtherScore(),
                settings.getSettlementStatusOtherScore(),
                DEFAULT_SETTLEMENT_STATUS_OTHER_SCORE,
                0d,
                100d
        ));
        settings.setSettlementMissingDocumentPenalty(resolveDouble(
                request.getSettlementMissingDocumentPenalty(),
                settings.getSettlementMissingDocumentPenalty(),
                DEFAULT_SETTLEMENT_MISSING_DOCUMENT_PENALTY,
                0d,
                100d
        ));

        int thresholdCritique = resolveInt(
                request.getSettlementThresholdCritique(),
                settings.getSettlementThresholdCritique(),
                DEFAULT_SETTLEMENT_THRESHOLD_CRITIQUE,
                0,
                100
        );
        int thresholdHaute = resolveInt(
                request.getSettlementThresholdHaute(),
                settings.getSettlementThresholdHaute(),
                DEFAULT_SETTLEMENT_THRESHOLD_HAUTE,
                0,
                thresholdCritique
        );
        int thresholdMoyenne = resolveInt(
                request.getSettlementThresholdMoyenne(),
                settings.getSettlementThresholdMoyenne(),
                DEFAULT_SETTLEMENT_THRESHOLD_MOYENNE,
                0,
                thresholdHaute
        );

        settings.setSettlementThresholdCritique(thresholdCritique);
        settings.setSettlementThresholdHaute(thresholdHaute);
        settings.setSettlementThresholdMoyenne(thresholdMoyenne);

        settings.setUpdatedAt(LocalDateTime.now());
        settings.setUpdatedBy(userId);

        DashboardOptimizationSettingsJpa saved = repository.save(settings);
        return toResponse(saved);
    }

    private DashboardOptimizationSettingsJpa defaultSettings(String updatedBy) {
        DashboardOptimizationSettingsJpa s = new DashboardOptimizationSettingsJpa();
        s.setId(DashboardOptimizationSettingsJpa.DEFAULT_ID);
        s.setDemandWeightM0(DEFAULT_WEIGHT_M0);
        s.setDemandWeightM1(DEFAULT_WEIGHT_M1);
        s.setDemandWeightM2(DEFAULT_WEIGHT_M2);
        s.setDemandSafetyFactor(DEFAULT_DEMAND_SAFETY_FACTOR);
        s.setOperationalCapacityFactor(DEFAULT_OPERATIONAL_CAPACITY_FACTOR);
        s.setProcurementBudgetFactor(DEFAULT_PROCUREMENT_BUDGET_FACTOR);
        s.setCategoryCapacityFactor(DEFAULT_CATEGORY_CAPACITY_FACTOR);
        s.setMaxOptimizationIterations(DEFAULT_MAX_OPTIMIZATION_ITERATIONS);
        s.setSettlementAmountScoreCap(DEFAULT_SETTLEMENT_AMOUNT_SCORE_CAP);
        s.setSettlementOverdueScorePerDay(DEFAULT_SETTLEMENT_OVERDUE_SCORE_PER_DAY);
        s.setSettlementOverdueScoreCap(DEFAULT_SETTLEMENT_OVERDUE_SCORE_CAP);
        s.setSettlementStatusEnAttenteScore(DEFAULT_SETTLEMENT_STATUS_EN_ATTENTE_SCORE);
        s.setSettlementStatusPartiallyPaidScore(DEFAULT_SETTLEMENT_STATUS_PARTIALLY_PAID_SCORE);
        s.setSettlementStatusValidatedScore(DEFAULT_SETTLEMENT_STATUS_VALIDATED_SCORE);
        s.setSettlementStatusOtherScore(DEFAULT_SETTLEMENT_STATUS_OTHER_SCORE);
        s.setSettlementMissingDocumentPenalty(DEFAULT_SETTLEMENT_MISSING_DOCUMENT_PENALTY);
        s.setSettlementThresholdCritique(DEFAULT_SETTLEMENT_THRESHOLD_CRITIQUE);
        s.setSettlementThresholdHaute(DEFAULT_SETTLEMENT_THRESHOLD_HAUTE);
        s.setSettlementThresholdMoyenne(DEFAULT_SETTLEMENT_THRESHOLD_MOYENNE);
        s.setUpdatedAt(LocalDateTime.now());
        s.setUpdatedBy(updatedBy);
        return s;
    }

    private OptimizationSettingsResponse toResponse(DashboardOptimizationSettingsJpa settings) {
        return OptimizationSettingsResponse.builder()
                .demandWeightM0(settings.getDemandWeightM0())
                .demandWeightM1(settings.getDemandWeightM1())
                .demandWeightM2(settings.getDemandWeightM2())
                .demandSafetyFactor(settings.getDemandSafetyFactor())
                .operationalCapacityFactor(settings.getOperationalCapacityFactor())
                .procurementBudgetFactor(settings.getProcurementBudgetFactor())
                .categoryCapacityFactor(settings.getCategoryCapacityFactor())
                .maxOptimizationIterations(settings.getMaxOptimizationIterations())
                .settlementAmountScoreCap(settings.getSettlementAmountScoreCap())
                .settlementOverdueScorePerDay(settings.getSettlementOverdueScorePerDay())
                .settlementOverdueScoreCap(settings.getSettlementOverdueScoreCap())
                .settlementStatusEnAttenteScore(settings.getSettlementStatusEnAttenteScore())
                .settlementStatusPartiallyPaidScore(settings.getSettlementStatusPartiallyPaidScore())
                .settlementStatusValidatedScore(settings.getSettlementStatusValidatedScore())
                .settlementStatusOtherScore(settings.getSettlementStatusOtherScore())
                .settlementMissingDocumentPenalty(settings.getSettlementMissingDocumentPenalty())
                .settlementThresholdCritique(settings.getSettlementThresholdCritique())
                .settlementThresholdHaute(settings.getSettlementThresholdHaute())
                .settlementThresholdMoyenne(settings.getSettlementThresholdMoyenne())
                .updatedAt(settings.getUpdatedAt())
                .updatedBy(settings.getUpdatedBy())
                .build();
    }

    private double resolveDouble(Double requested, Double current, double fallback, double min, double max) {
        double safeValue = requested != null
                ? requested
                : (current != null ? current : fallback);
        return clamp(safeValue, min, max);
    }

    private int resolveInt(Integer requested, Integer current, int fallback, int min, int max) {
        int safeValue = requested != null
                ? requested
                : (current != null ? current : fallback);
        return clamp(safeValue, min, max);
    }

    private double clamp(double value, double min, double max) {
        if (Double.isNaN(value) || Double.isInfinite(value)) {
            return min;
        }
        return Math.max(min, Math.min(max, value));
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
