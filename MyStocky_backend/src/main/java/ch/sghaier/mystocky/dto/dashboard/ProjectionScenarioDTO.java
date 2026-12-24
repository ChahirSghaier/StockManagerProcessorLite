package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProjectionScenarioDTO {
    private String key;
    private String label;
    private BigDecimal projectedRevenue;
    private BigDecimal projectedProfit;
    private Double revenueGapPercentVsBase;
}
