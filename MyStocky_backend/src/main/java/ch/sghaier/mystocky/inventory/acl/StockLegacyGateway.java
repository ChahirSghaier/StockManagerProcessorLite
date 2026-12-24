package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.model.StockMovement;
import ch.sghaier.mystocky.inventory.domain.model.Warehouse;
import ch.sghaier.mystocky.inventory.domain.vo.StockDelta;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface StockLegacyGateway {
    void applyStockDeltaBatch(List<StockDelta> deltas, String userId);
    List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDelta> deltas, String userId);
    Optional<StockItem> findBalance(String productId, String locationCode, String unit);
    List<StockItem> findBalancesByProduct(String productId);
    List<StockItem> findBalancesByLocation(String locationCode);
    List<StockMovement> findMovementsByProduct(String productId);
    List<StockMovement> findRecentMovements(int limit);
    Map<String, Integer> findReservedByProduct(String productId);
    List<Warehouse> findActiveWarehouses();
    Optional<Warehouse> findWarehouseByCode(String code);
}
