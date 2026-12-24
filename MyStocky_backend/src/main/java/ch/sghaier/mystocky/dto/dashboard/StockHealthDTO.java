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
public class StockHealthDTO {
    private Integer totalProducts;
    private Integer healthyStockCount;
    private Integer lowStockCount;
    private Integer outOfStockCount;
    private Integer dormantStockCount;
    
    private Double healthyStockPercent;
    private Double lowStockPercent;
    private Double outOfStockPercent;
    private Double dormantStockPercent;
    
    private List<StockHealthSegment> segments;
    
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StockHealthSegment {
        private String label;
        private Integer count;
        private Double percent;
        private String color;
    }
}
