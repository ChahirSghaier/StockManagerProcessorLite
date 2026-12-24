package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.vo.StockAvailability;
import java.util.List;
import java.util.Map;

public class InventoryDomainService {

    public StockAvailability computeAvailability(String productId, List<StockItem> balances, double totalReserved) {
        double available = balances.stream().mapToDouble(StockItem::getCurrentQuantity).sum();
        double sellable = Math.max(0, available - totalReserved);
        return new StockAvailability(productId, available, totalReserved, sellable, 0, Map.of());
    }

    public boolean hasSufficientStock(List<StockItem> balances, String unit, double requestedQuantity) {
        return balances.stream()
            .filter(b -> b.getUnitName().equals(unit))
            .mapToDouble(StockItem::getCurrentQuantity)
            .sum() >= requestedQuantity;
    }
}
