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
public class AbcItemDTO {
    private String productId;
    private String productName;
    private String sku;
    private BigDecimal revenueTtc;
    private double revenuePercent;
    private double cumulativePercent;
    private String abcClass;
}
