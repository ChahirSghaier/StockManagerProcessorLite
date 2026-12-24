package ch.sghaier.mystocky.inventory.application;

import ch.sghaier.mystocky.inventory.acl.StockLegacyGateway;
import ch.sghaier.mystocky.inventory.api.InventoryCommandService;
import ch.sghaier.mystocky.inventory.api.InventoryEventPublisher;
import ch.sghaier.mystocky.inventory.api.InventoryQueryService;
import ch.sghaier.mystocky.inventory.domain.enums.MovementType;
import ch.sghaier.mystocky.inventory.domain.enums.OriginType;
import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.model.StockMovement;
import ch.sghaier.mystocky.inventory.domain.vo.StockAvailability;
import ch.sghaier.mystocky.inventory.domain.vo.StockDelta;
import ch.sghaier.mystocky.inventory.event.StockAdjustedEvent;
import ch.sghaier.mystocky.inventory.event.TransferCreatedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class InventoryApplicationService implements InventoryCommandService, InventoryQueryService {

    private final StockLegacyGateway legacyGateway;
    private final InventoryEventPublisher eventPublisher;

    @Override
    @Transactional
    public void recordInMovement(String productId, String locationCode, String unit,
                                  double quantity, String originType, String originId) {
        recordInMovementAndReturnId(productId, locationCode, unit, quantity, originType, originId);
    }

    @Transactional
    public String recordInMovementAndReturnId(String productId, String locationCode, String unit,
                                               double quantity, String originType, String originId) {
        StockDelta delta = new StockDelta(productId, unit, locationCode, quantity,
            MovementType.IN, OriginType.valueOf(originType), originId);
        List<String> movementIds = legacyGateway.applyStockDeltaBatchAndReturnMovementIds(List.of(delta), "system");
        if (movementIds.size() != 1) {
            throw new IllegalStateException("Expected one persisted stock movement, got " + movementIds.size());
        }
        eventPublisher.publish(new StockAdjustedEvent(productId, locationCode, unit, quantity,
            MovementType.IN, OriginType.valueOf(originType), originId, LocalDateTime.now()));
        return movementIds.get(0);
    }

    @Override
    @Transactional
    public void recordOutMovement(String productId, String locationCode, String unit,
                                   double quantity, String originType, String originId) {
        recordOutMovementAndReturnId(productId, locationCode, unit, quantity, originType, originId);
    }

    @Transactional
    public String recordOutMovementAndReturnId(String productId, String locationCode, String unit,
                                                double quantity, String originType, String originId) {
        StockDelta delta = new StockDelta(productId, unit, locationCode, -quantity,
            MovementType.OUT, OriginType.valueOf(originType), originId);
        List<String> movementIds = legacyGateway.applyStockDeltaBatchAndReturnMovementIds(List.of(delta), "system");
        if (movementIds.size() != 1) {
            throw new IllegalStateException("Expected one persisted stock movement, got " + movementIds.size());
        }
        eventPublisher.publish(new StockAdjustedEvent(productId, locationCode, unit, quantity,
            MovementType.OUT, OriginType.valueOf(originType), originId, LocalDateTime.now()));
        return movementIds.get(0);
    }

    @Override
    public void recordTransfer(String productId, String sourceLocationCode, String destinationLocationCode,
                                String unit, double quantity, String originId) {
        StockDelta sourceDelta = new StockDelta(productId, unit, sourceLocationCode, -quantity,
            MovementType.TRANSFER, OriginType.TRANSFER, originId);
        StockDelta destDelta = new StockDelta(productId, unit, destinationLocationCode, quantity,
            MovementType.TRANSFER, OriginType.TRANSFER, originId);
        legacyGateway.applyStockDeltaBatch(List.of(sourceDelta, destDelta), "system");
        eventPublisher.publish(new TransferCreatedEvent(productId, sourceLocationCode, destinationLocationCode,
            unit, quantity, LocalDateTime.now()));
    }

    @Override
    public void applyAdjustment(String productId, String locationCode, String unit,
                                 double newQuantity, String reason) {
        StockDelta delta = new StockDelta(productId, unit, locationCode, newQuantity,
            MovementType.ADJUSTMENT, OriginType.MANUAL_ADJUSTMENT, reason);
        legacyGateway.applyStockDeltaBatch(List.of(delta), "system");
        eventPublisher.publish(new StockAdjustedEvent(productId, locationCode, unit, newQuantity,
            MovementType.ADJUSTMENT, OriginType.MANUAL_ADJUSTMENT, reason, LocalDateTime.now()));
    }

    @Override
    public void applyDeltas(List<StockDelta> deltas) {
        legacyGateway.applyStockDeltaBatch(deltas, "system");
    }

    @Override
    public StockAvailability getAvailability(String productId) {
        List<StockItem> balances = legacyGateway.findBalancesByProduct(productId);
        double available = balances.stream().mapToDouble(StockItem::getCurrentQuantity).sum();
        double reserved = legacyGateway.findReservedByProduct(productId).values().stream()
            .mapToInt(Integer::intValue).sum();
        double sellable = Math.max(0, available - reserved);
        return new StockAvailability(productId, available, reserved, sellable, 0, Map.of());
    }

    @Override
    public Optional<StockItem> getBalance(String productId, String locationCode, String unit) {
        return legacyGateway.findBalance(productId, locationCode, unit);
    }

    @Override
    public List<StockItem> getWarehouseStock(String locationCode) {
        return legacyGateway.findBalancesByLocation(locationCode);
    }

    @Override
    public List<StockMovement> getHistory(String productId) {
        return legacyGateway.findMovementsByProduct(productId);
    }
}
