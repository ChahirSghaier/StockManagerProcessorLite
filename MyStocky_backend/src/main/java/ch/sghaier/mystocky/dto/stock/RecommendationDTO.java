package ch.sghaier.mystocky.dto.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RecommendationDTO {
    private String productId;
    private String productName;
    private String sku;
    private String action;
    private String priority;
    private int urgencyScore;
    private String reason;
    private RecommendationContext context;
}
