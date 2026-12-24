package ch.sghaier.mystocky.inventory.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentBalancePort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentLocationPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentProductPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentStockPort;
import ch.sghaier.mystocky.services.StockBalanceService;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.services.produit.StockLocationGuard;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

@Component
@Profile("jpa")
public class JpaInventoryAdjustmentAdapter implements InventoryAdjustmentProductPort,
        InventoryAdjustmentBalancePort, InventoryAdjustmentLocationPort, InventoryAdjustmentStockPort {
    private final JpaProductRepository products;
    private final StockBalanceService balances;
    private final ProductJsonParser productJsonParser;
    private final StockLocationGuard locationGuard;
    private final StockWriteService stockWriter;

    public JpaInventoryAdjustmentAdapter(
            JpaProductRepository products,
            StockBalanceService balances,
            ProductJsonParser productJsonParser,
            StockLocationGuard locationGuard,
            StockWriteService stockWriter) {
        this.products = products;
        this.balances = balances;
        this.productJsonParser = productJsonParser;
        this.locationGuard = locationGuard;
        this.stockWriter = stockWriter;
    }

    @Override
    public AdjustmentProduct requireProduct(String productId) {
        ProductJpa product = products.findById(productId)
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId));
        Map<String, StockInfo> stock = productJsonParser.parseStock(product);
        String unit = stock.isEmpty() ? "piece" : stock.values().iterator().next().getUnite();
        return new AdjustmentProduct(product.getId(), product.getSku(), unit);
    }

    @Override
    public java.math.BigDecimal currentQuantity(String productId, String locationCode, String unit) {
        StockBalanceJpa balance = balances.findByKey(productId, locationCode, unit);
        return balance != null && balance.getCurrentQuantity() != null
                ? java.math.BigDecimal.valueOf(balance.getCurrentQuantity())
                : null;
    }

    @Override
    public void requireKnownLocation(String locationCode) {
        locationGuard.requireKnownLocation(locationCode);
    }

    @Override
    public boolean write(AdjustmentMovement movement) {
        StockMovementCommand command = StockMovementCommand.builder()
                .produitId(movement.productId())
                .sku(movement.sku())
                .unite(movement.unit())
                .localisationDestination(movement.locationCode())
                .localisationSource(movement.locationCode())
                .quantite(movement.quantity())
                .type(movement.increase() ? MovementType.ADJUSTMENT_IN : MovementType.ADJUSTMENT_OUT)
                .origin("INVENTORY")
                .originType(OriginType.INVENTORY)
                .originId(movement.adjustmentId())
                .idempotencyKey(movement.idempotencyKey())
                .timestamp(LocalDateTime.now())
                .build();
        return stockWriter.writeStockChange(command);
    }
}
