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
public class ProductHealthScoreDTO {
    private String productId;
    private String productName;
    private String sku;
    private String categoryId;
    private int healthScore;
    private String healthLevel;
    private String rotationLevel;
    private double marginPercent;
    private String abcClass;
    private boolean deadStock;
}
