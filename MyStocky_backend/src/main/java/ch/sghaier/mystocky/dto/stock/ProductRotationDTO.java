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
public class ProductRotationDTO {
    private String productId;
    private String productName;
    private String sku;
    private String categoryId;
    private long qtySold;
    private double averageStock;
    private double rotationScore;
    private String rotationLevel;
    private BigDecimal stockValueTtc;
}
