package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardResponse {
    private StatisticsDTO statistics;
    private List<ActivityDTO> recentActivities;
    private MetricsDTO metrics;
    private KpiIndicatifsDTO kpiIndicatifs;
    private ProfitOptimizationDTO profitOptimization;
}
