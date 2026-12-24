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
public class ProductProfitabilityDTO {
    private String productId;
    private String productName;
    private String sku;
    private long qtySold;
    private BigDecimal revenueTtc;
    private BigDecimal costHt;
    private BigDecimal grossProfitHt;
    private Double marginPercent;
}
