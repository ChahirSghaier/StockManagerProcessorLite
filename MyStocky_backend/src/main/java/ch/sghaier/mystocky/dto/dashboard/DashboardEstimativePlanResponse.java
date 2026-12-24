package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardEstimativePlanResponse {
    private Integer horizonMonths;
    private LocalDateTime generatedAt;

    private List<ProjectionPointDTO> monthlyProjection;
    private List<ProjectionScenarioDTO> scenarios;

    private BigDecimal projectedRevenueBase;
    private BigDecimal projectedProfitBase;
    private Double projectionConfidenceScore;
    private String projectionConfidenceLevel;

    private Integer riskScore;
    private String riskLevel;
    private List<String> riskReasons;

    private Double capacityPressurePercent;
    private Double budgetPressurePercent;
    private Integer saturatedConstraintsCount;
    private Integer criticalConstraintsCount;

    private List<String> analyticsInsights;
    private List<String> strategicRecommendations;
}
