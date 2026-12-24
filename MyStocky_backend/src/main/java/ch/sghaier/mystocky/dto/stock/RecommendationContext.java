package ch.sghaier.mystocky.dto.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RecommendationContext {
    private int healthScore;
    private double rotationDays;
    private String velocityState;
    private String abcClass;
    private double marginPercent;
    private long currentStock;
    private BigDecimal stockValueTtc;
    private long daysSinceLastSale;
}
