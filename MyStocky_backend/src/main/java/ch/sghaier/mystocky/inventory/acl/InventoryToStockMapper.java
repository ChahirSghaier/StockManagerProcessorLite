package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.domain.vo.StockDelta;
import ch.sghaier.mystocky.inventory.domain.vo.StockAvailability;
import ch.sghaier.mystocky.services.produit.IStockService;
import java.math.BigDecimal;
import java.util.Map;

import org.springframework.stereotype.Component;

@Component
public class InventoryToStockMapper {

    public IStockService.StockDeltaLine toLegacyDeltaLine(StockDelta delta) {
        return new IStockService.StockDeltaLine(
            delta.productId(),
            delta.unit(),
            BigDecimal.valueOf(delta.quantity()),
            delta.locationCode(),
            delta.originType().name(),
            delta.originId(),
            null, null, null, null, null
        );
    }

    public StockAvailabilityResponse toResponse(StockAvailability availability) {
        return new StockAvailabilityResponse(
            availability.productId(), availability.available(),
            availability.reserved(), availability.sellable(), availability.perUnit()
        );
    }

    public record StockAvailabilityResponse(
        String productId, double available, double reserved,
        double sellable, Map<String, Double> perUnit
    ) {}
}
