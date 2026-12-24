package ch.sghaier.mystocky.dto.stock;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class InventoryAdjustmentLineResponse {
    private String productId;
    private BigDecimal expectedQuantity;
    private BigDecimal countedQuantity;
    private BigDecimal difference;
    private String adjustmentType;
}
