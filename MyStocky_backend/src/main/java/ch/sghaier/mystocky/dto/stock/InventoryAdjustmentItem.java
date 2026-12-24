package ch.sghaier.mystocky.dto.stock;

import lombok.Data;

import java.math.BigDecimal;

@Data
public class InventoryAdjustmentItem {
    private String productId;
    private BigDecimal countedQuantity;
}
