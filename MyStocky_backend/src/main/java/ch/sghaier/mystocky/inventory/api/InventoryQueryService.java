package ch.sghaier.mystocky.inventory.api;

import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.model.StockMovement;
import ch.sghaier.mystocky.inventory.domain.vo.StockAvailability;
import java.util.List;
import java.util.Optional;

public interface InventoryQueryService {
    StockAvailability getAvailability(String productId);
    Optional<StockItem> getBalance(String productId, String locationCode, String unit);
    List<StockItem> getWarehouseStock(String locationCode);
    List<StockMovement> getHistory(String productId);
}
