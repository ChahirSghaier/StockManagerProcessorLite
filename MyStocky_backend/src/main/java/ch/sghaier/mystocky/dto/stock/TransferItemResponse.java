package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class TransferItemResponse {
    private String productId;
    private String sku;
    private String productName;
    private BigDecimal quantity;
    private String unit;
}
