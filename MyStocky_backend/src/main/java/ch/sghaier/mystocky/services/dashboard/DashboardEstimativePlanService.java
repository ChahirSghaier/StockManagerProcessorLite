package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.dto.dashboard.ConstraintDiagnosticDTO;
import ch.sghaier.mystocky.dto.dashboard.DashboardEstimativePlanResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.KpiIndicatifsDTO;
import ch.sghaier.mystocky.dto.dashboard.MetricsDTO;
import ch.sghaier.mystocky.dto.dashboard.ProfitOptimizationDTO;
import ch.sghaier.mystocky.dto.dashboard.ProjectionPointDTO;
import ch.sghaier.mystocky.dto.dashboard.ProjectionScenarioDTO;
import ch.sghaier.mystocky.dto.dashboard.StatisticsDTO;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
public class DashboardEstimativePlanService {

    private static final int MAX_ESTIMATIVE_HORIZON_MONTHS = 12;
    private static final DateTimeFormatter ESTIMATIVE_MONTH_LABEL_FORMAT = DateTimeFormatter.ofPattern("MMM yy", Locale.FRANCE);

    public DashboardEstimativePlanResponse buildEstimativePlan(int horizonMonths, DashboardResponse dashboard) {
        int safeHorizon = Math.max(1, Math.min(MAX_ESTIMATIVE_HORIZON_MONTHS, horizonMonths));

        StatisticsDTO statistics = dashboard != null ? dashboard.getStatistics() : null;
        MetricsDTO metrics = dashboard != null ? dashboard.getMetrics() : null;
        KpiIndicatifsDTO kpi = dashboard != null ? dashboard.getKpiIndicatifs() : null;
        ProfitOptimizationDTO optimization = dashboard != null ? dashboard.getProfitOptimization() : null;

        BigDecimal initialRevenue = safeMoney(statistics != null ? statistics.getMonthlyRevenue() : null).max(BigDecimal.ZERO);
        double growthRate = clampDouble(safeDouble(metrics != null ? metrics.getRevenueChangePercent() : null) / 100d, -0.40d, 0.80d);
        double marginRate = clampDouble(safeDouble(kpi != null ? kpi.getGrossMarginRatePercent() : null) / 100d, 0d, 1d);
        double mapeRate = clampDouble(safeDouble(kpi != null ? kpi.getDemandForecastMapePercent() : null) / 100d, 0d, 1d);
        double spread = clampDouble(0.08d + (mapeRate * 0.55d), 0.05d, 0.35d);

        List<ProjectionPointDTO> monthlyProjection = new ArrayList<>();
        BigDecimal rollingRevenue = initialRevenue;

        for (int monthOffset = 1; monthOffset <= safeHorizon; monthOffset++) {
            BigDecimal revenueBase = positive(rollingRevenue.multiply(BigDecimal.valueOf(1d + growthRate)));
            BigDecimal revenueConservative = positive(rollingRevenue.multiply(BigDecimal.valueOf(1d + growthRate - spread)));
            BigDecimal revenueOptimistic = positive(rollingRevenue.multiply(BigDecimal.valueOf(1d + growthRate + spread)));
            BigDecimal profitBase = positive(revenueBase.multiply(BigDecimal.valueOf(marginRate)));

            monthlyProjection.add(ProjectionPointDTO.builder()
                    .monthLabel(YearMonth.now().plusMonths(monthOffset).format(ESTIMATIVE_MONTH_LABEL_FORMAT))
                    .revenueConservative(scaleMoney(revenueConservative))
                    .revenueBase(scaleMoney(revenueBase))
                    .revenueOptimistic(scaleMoney(revenueOptimistic))
                    .profitBase(scaleMoney(profitBase))
                    .build());

            rollingRevenue = revenueBase;
        }

        BigDecimal projectedRevenueConservative = monthlyProjection.stream()
                .map(ProjectionPointDTO::getRevenueConservative)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal projectedRevenueBase = monthlyProjection.stream()
                .map(ProjectionPointDTO::getRevenueBase)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal projectedRevenueOptimistic = monthlyProjection.stream()
                .map(ProjectionPointDTO::getRevenueOptimistic)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal projectedProfitBase = monthlyProjection.stream()
                .map(ProjectionPointDTO::getProfitBase)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal projectedProfitConservative = positive(projectedRevenueConservative.multiply(BigDecimal.valueOf(marginRate)));
        BigDecimal projectedProfitOptimistic = positive(projectedRevenueOptimistic.multiply(BigDecimal.valueOf(marginRate)));

        double confidenceScore = computeProjectionConfidenceScore(kpi, mapeRate);
        String confidenceLevel = resolveConfidenceLevel(confidenceScore);

        RiskComputation risk = computeRiskSummary(statistics, metrics, kpi);

        BigDecimal capacityUsed = safeMoney(optimization != null ? optimization.getCapacityUsed() : null);
        BigDecimal operationalCapacity = safeMoney(optimization != null ? optimization.getOperationalCapacity() : null);
        BigDecimal budgetUsed = safeMoney(optimization != null ? optimization.getBudgetUsed() : null);
        BigDecimal procurementBudget = safeMoney(optimization != null ? optimization.getProcurementBudget() : null);

        double capacityPressurePercent = ratioPercent(capacityUsed, operationalCapacity);
        double budgetPressurePercent = ratioPercent(budgetUsed, procurementBudget);

        List<ConstraintDiagnosticDTO> diagnostics = optimization != null
                ? safeList(optimization.getConstraintDiagnostics())
                : List.of();

        int saturatedConstraintsCount = (int) diagnostics.stream()
                .filter(Objects::nonNull)
                .filter(diagnostic -> safeDouble(diagnostic.getSaturationPercent()) >= 85d)
                .count();
        int criticalConstraintsCount = (int) diagnostics.stream()
                .filter(Objects::nonNull)
                .filter(diagnostic -> safeDouble(diagnostic.getSaturationPercent()) >= 95d)
                .count();

        List<String> analyticsInsights = buildEstimativeInsights(
                projectedRevenueBase, confidenceScore, risk, optimization, kpi);
        List<String> strategicRecommendations = buildStrategicRecommendations(
                risk, capacityPressurePercent, budgetPressurePercent, kpi, confidenceScore);

        List<ProjectionScenarioDTO> scenarios = List.of(
                buildProjectionScenario("conservative", "Scenario prudent", projectedRevenueConservative, projectedProfitConservative, projectedRevenueBase),
                buildProjectionScenario("base", "Scenario central", projectedRevenueBase, projectedProfitBase, projectedRevenueBase),
                buildProjectionScenario("optimistic", "Scenario offensif", projectedRevenueOptimistic, projectedProfitOptimistic, projectedRevenueBase)
        );

        return DashboardEstimativePlanResponse.builder()
                .horizonMonths(safeHorizon)
                .generatedAt(LocalDateTime.now())
                .monthlyProjection(monthlyProjection)
                .scenarios(scenarios)
                .projectedRevenueBase(scaleMoney(projectedRevenueBase))
                .projectedProfitBase(scaleMoney(projectedProfitBase))
                .projectionConfidenceScore(roundPercent(confidenceScore))
                .projectionConfidenceLevel(confidenceLevel)
                .riskScore(risk.score())
                .riskLevel(risk.level())
                .riskReasons(risk.reasons())
                .capacityPressurePercent(roundPercent(capacityPressurePercent))
                .budgetPressurePercent(roundPercent(budgetPressurePercent))
                .saturatedConstraintsCount(saturatedConstraintsCount)
                .criticalConstraintsCount(criticalConstraintsCount)
                .analyticsInsights(analyticsInsights)
                .strategicRecommendations(strategicRecommendations)
                .build();
    }

    private ProjectionScenarioDTO buildProjectionScenario(
            String key, String label, BigDecimal projectedRevenue,
            BigDecimal projectedProfit, BigDecimal baseRevenue) {
        BigDecimal safeRevenue = safeMoney(projectedRevenue);
        BigDecimal safeProfit = safeMoney(projectedProfit);
        BigDecimal safeBaseRevenue = safeMoney(baseRevenue);

        double revenueGapPercent = 0d;
        if (safeBaseRevenue.compareTo(BigDecimal.ZERO) > 0) {
            revenueGapPercent = safeRevenue.subtract(safeBaseRevenue)
                    .divide(safeBaseRevenue, MathContext.DECIMAL64)
                    .multiply(BigDecimal.valueOf(100d)).doubleValue();
        }

        return ProjectionScenarioDTO.builder()
                .key(key).label(label)
                .projectedRevenue(scaleMoney(safeRevenue))
                .projectedProfit(scaleMoney(safeProfit))
                .revenueGapPercentVsBase(roundPercent(revenueGapPercent))
                .build();
    }

    private List<String> buildEstimativeInsights(
            BigDecimal projectedRevenueBase, double confidenceScore,
            RiskComputation risk, ProfitOptimizationDTO optimization, KpiIndicatifsDTO kpi) {
        List<String> insights = new ArrayList<>();

        if (safeMoney(projectedRevenueBase).compareTo(BigDecimal.ZERO) <= 0) {
            insights.add("Projection CA quasi nulle: verifier les flux de facturation et la demande.");
        }
        if (confidenceScore < 60d) {
            insights.add("Confiance prevision faible: augmenter la profondeur historique et fiabiliser les donnees ventes.");
        }
        if ("Eleve".equals(risk.level())) {
            insights.add("Risque eleve detecte: prioriser recouvrement, reapprovisionnement critique et revision prix.");
        } else if ("Moyen".equals(risk.level())) {
            insights.add("Risque moyen: ajuster le mix recommande et suivre la saturation des contraintes.");
        }

        boolean hasCriticalConstraint = optimization != null
                && safeList(optimization.getConstraintDiagnostics()).stream()
                .filter(Objects::nonNull)
                .anyMatch(item -> safeDouble(item.getSaturationPercent()) >= 95d);
        if (hasCriticalConstraint) {
            insights.add("Au moins une contrainte est quasi saturee (> 95%): considerer un assouplissement capacitaire ou budgetaire.");
        }
        if (safeDouble(kpi != null ? kpi.getGrossMarginRatePercent() : null) < 15d) {
            insights.add("Marge brute faible: reviser la tarification ou les conditions d'achat des references peu contributives.");
        }

        return insights;
    }

    private List<String> buildStrategicRecommendations(
            RiskComputation risk, double capacityPressurePercent, double budgetPressurePercent,
            KpiIndicatifsDTO kpi, double confidenceScore) {
        List<String> recommendations = new ArrayList<>();

        if ("Eleve".equals(risk.level())) {
            recommendations.add("Prioriser les factures en attente de paiement et renforcer le recouvrement cette semaine.");
        }
        if (capacityPressurePercent >= 90d) {
            recommendations.add("Capacite operationnelle presque saturee: planifier un ajustement de charge ou de ressources.");
        }
        if (budgetPressurePercent >= 90d) {
            recommendations.add("Budget achat sous tension: cibler les references a rotation rapide et forte marge.");
        }
        if (safeDouble(kpi != null ? kpi.getStockCoverageDays() : null) <= 3d) {
            recommendations.add("Couverture stock critique: lancer un reapprovisionnement prioritaire sur les produits strategiques.");
        }
        if (confidenceScore < 60d) {
            recommendations.add("Confiance prevision faible: augmenter les donnees historiques et verifier la qualite de codification.");
        }
        if (recommendations.isEmpty()) {
            recommendations.add("Trajectoire stable: maintenir le mix recommande et surveiller les contraintes toutes les 24h.");
        }

        return recommendations;
    }

    private RiskComputation computeRiskSummary(StatisticsDTO statistics, MetricsDTO metrics, KpiIndicatifsDTO kpi) {
        int score = 0;
        List<String> reasons = new ArrayList<>();

        int pendingInvoices = statistics != null && statistics.getPendingInvoices() != null
                ? statistics.getPendingInvoices() : 0;
        double paymentRate = safeDouble(kpi != null ? kpi.getPaymentRatePercent() : null);
        double stockCoverageDays = safeDouble(kpi != null ? kpi.getStockCoverageDays() : null);
        double mape = safeDouble(kpi != null ? kpi.getDemandForecastMapePercent() : null);
        int demandSample = kpi != null && kpi.getDemandForecastSampleSize() != null
                ? kpi.getDemandForecastSampleSize() : 0;
        double revenueChangePercent = safeDouble(metrics != null ? metrics.getRevenueChangePercent() : null);

        if (pendingInvoices > 0 && paymentRate < 75d) { score += 28; reasons.add("Encaissement lent avec factures en attente."); }
        if (stockCoverageDays <= 3d) { score += 30; reasons.add("Couverture stock tres faible (<= 3 jours)."); }
        else if (stockCoverageDays <= 7d) { score += 14; reasons.add("Couverture stock moderee (<= 7 jours)."); }
        if (mape > 18d) { score += 20; reasons.add("Erreur de prevision elevee (MAPE > 18%)."); }
        else if (mape > 12d) { score += 10; reasons.add("Erreur de prevision a surveiller (MAPE > 12%)."); }
        if (revenueChangePercent < 0d) { score += 15; reasons.add("Tendance revenus negative."); }
        if (demandSample < 5) { score += 10; reasons.add("Echantillon de backtest limite (< 5 produits)."); }

        int normalizedScore = (int) Math.round(clampDouble(score, 0d, 100d));
        String riskLevel = "Faible";
        if (normalizedScore >= 65) riskLevel = "Eleve";
        else if (normalizedScore >= 35) riskLevel = "Moyen";

        return new RiskComputation(normalizedScore, riskLevel, reasons);
    }

    private double computeProjectionConfidenceScore(KpiIndicatifsDTO kpi, double mapeRate) {
        double accuracy = clampDouble(safeDouble(kpi != null ? kpi.getDemandForecastAccuracyPercent() : null), 0d, 100d);
        double coverageDays = safeDouble(kpi != null ? kpi.getStockCoverageDays() : null);
        double coveragePenalty = coverageDays < 5d ? 8d : 0d;
        double volatilityPenalty = mapeRate * 30d;
        return clampDouble(Math.round(accuracy - volatilityPenalty - coveragePenalty), 0d, 100d);
    }

    private String resolveConfidenceLevel(double confidenceScore) {
        if (confidenceScore >= 80d) return "Elevee";
        if (confidenceScore >= 60d) return "Moyenne";
        return "Faible";
    }

    private static BigDecimal safeMoney(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) < 0) return BigDecimal.ZERO;
        return value;
    }

    private static BigDecimal positive(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0) return BigDecimal.ZERO;
        return value;
    }

    private static double safeDouble(Double value) {
        if (value == null || Double.isNaN(value) || Double.isInfinite(value)) return 0d;
        return value;
    }

    private static double clampDouble(double value, double min, double max) {
        if (Double.isNaN(value) || Double.isInfinite(value)) return min;
        return Math.max(min, Math.min(max, value));
    }

    private static double ratioPercent(BigDecimal used, BigDecimal limit) {
        BigDecimal safeLimit = safeMoney(limit);
        if (safeLimit.compareTo(BigDecimal.ZERO) <= 0) return 0d;
        return clampDouble(safeMoney(used).divide(safeLimit, MathContext.DECIMAL64)
                .multiply(BigDecimal.valueOf(100d)).doubleValue(), 0d, 999d);
    }

    private static Double roundPercent(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) return 0d;
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static BigDecimal scaleMoney(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private static <T> List<T> safeList(List<T> values) {
        return values == null ? List.of() : values;
    }

    private record RiskComputation(int score, String level, List<String> reasons) {}
}
