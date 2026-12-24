package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class InventoryLineResponse {
    private String productId;
    private String sku;
    private String label;
    private BigDecimal expectedQuantity;
    private String unit;
}
