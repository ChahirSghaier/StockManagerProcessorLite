package ch.sghaier.mystocky.inventory.application.adjustment;

import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentBalancePort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentLocationPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentProductPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentStockPort;
import ch.sghaier.mystocky.inventory.domain.adjustment.InventoryAdjustmentPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class InventoryAdjustmentUseCase {
    private final InventoryAdjustmentProductPort products;
    private final InventoryAdjustmentBalancePort balances;
    private final InventoryAdjustmentLocationPort locations;
    private final InventoryAdjustmentStockPort stock;
    private final InventoryAdjustmentPolicy policy;

    public InventoryAdjustmentUseCase(
            InventoryAdjustmentProductPort products,
            InventoryAdjustmentBalancePort balances,
            InventoryAdjustmentLocationPort locations,
            InventoryAdjustmentStockPort stock) {
        this.products = products;
        this.balances = balances;
        this.locations = locations;
        this.stock = stock;
        this.policy = new InventoryAdjustmentPolicy();
    }

    @Transactional
    public InventoryAdjustmentResult execute(InventoryAdjustmentCommand command) {
        if (command == null || command.locationCode() == null) {
            throw new IllegalArgumentException("locationId is required");
        }
        locations.requireKnownLocation(command.locationCode());
        if (command.items() == null || command.items().isEmpty()) {
            throw new IllegalArgumentException("At least one item is required");
        }

        String adjustmentId = UUID.randomUUID().toString();
        List<InventoryAdjustmentResult.Line> lines = new ArrayList<>();
        for (InventoryAdjustmentCommand.Item item : command.items()) {
            if (item == null || item.productId() == null || item.countedQuantity() == null) {
                throw new IllegalArgumentException("productId and countedQuantity are required for each item");
            }

            InventoryAdjustmentProductPort.AdjustmentProduct product = products.requireProduct(item.productId());
            BigDecimal current = balances.currentQuantity(product.id(), command.locationCode(), product.unit());
            BigDecimal expected = current != null ? current : BigDecimal.ZERO;
            InventoryAdjustmentPolicy.Variance variance = policy.evaluate(expected, item.countedQuantity());

            if (variance.difference().signum() != 0) {
                String baseKey = command.idempotencyKey() != null
                        ? command.idempotencyKey()
                        : "INV-" + adjustmentId;
                stock.write(new InventoryAdjustmentStockPort.AdjustmentMovement(
                        adjustmentId,
                        product.id(),
                        product.sku(),
                        product.unit(),
                        command.locationCode(),
                        variance.difference().abs(),
                        variance.difference().signum() > 0,
                        baseKey + "-" + product.id()));
            }

            lines.add(new InventoryAdjustmentResult.Line(
                    product.id(), expected, variance.counted(), variance.difference(), variance.type()));
        }
        return new InventoryAdjustmentResult(adjustmentId, command.locationCode(), List.copyOf(lines));
    }
}
