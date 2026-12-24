package ch.sghaier.mystocky.inventory.internal.adjustment;

import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentBalancePort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentLocationPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentProductPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentStockPort;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
@Profile("test")
public class InMemoryInventoryAdjustmentAdapter implements InventoryAdjustmentProductPort,
        InventoryAdjustmentBalancePort, InventoryAdjustmentLocationPort, InventoryAdjustmentStockPort {
    @Override
    public AdjustmentProduct requireProduct(String productId) {
        throw new UnsupportedOperationException("Inventory adjustment requires the JPA adapter");
    }

    @Override
    public BigDecimal currentQuantity(String productId, String locationCode, String unit) {
        throw new UnsupportedOperationException("Inventory adjustment requires the JPA adapter");
    }

    @Override
    public void requireKnownLocation(String locationCode) {
        throw new UnsupportedOperationException("Inventory adjustment requires the JPA adapter");
    }

    @Override
    public boolean write(AdjustmentMovement movement) {
        throw new UnsupportedOperationException("Inventory adjustment requires the JPA adapter");
    }
}
