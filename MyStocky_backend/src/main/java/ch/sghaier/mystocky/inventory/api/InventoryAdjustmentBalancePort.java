package ch.sghaier.mystocky.inventory.api;

import java.math.BigDecimal;

public interface InventoryAdjustmentBalancePort {
    BigDecimal currentQuantity(String productId, String locationCode, String unit);
}
