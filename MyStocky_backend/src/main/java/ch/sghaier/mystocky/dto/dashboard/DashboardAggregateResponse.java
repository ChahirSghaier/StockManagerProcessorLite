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
public class DashboardAggregateResponse {
    private DashboardResponse dashboard;
    private List<TopSellingProductDTO> topSellingProducts;
    private List<StockAlertItemDTO> stockAlerts;
    private List<DailyRevenuePoint> revenueChart;
    private long totalProducts;
    private long totalStockValue;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DailyRevenuePoint {
        private String date;
        private BigDecimal value;
    }
}
