package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.domain.vo.StockKey;
import ch.sghaier.mystocky.inventory.internal.StockItemProjection;
import ch.sghaier.mystocky.inventory.internal.StockProjectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReservationAvailabilityService {

    private final StockProjectionService projectionService;
    private final ReservationRepository reservationRepository;

    public InventoryAvailability getAvailability(String productId, String unit) {
        double physical = projectionService.computeStockForProducts(Set.of(productId)).entrySet().stream()
            .filter(entry -> productId.equals(entry.getKey().productId())
                && unit.equals(entry.getKey().unit()))
            .mapToDouble(entry -> entry.getValue().quantity())
            .sum();
        double reserved = reservationRepository.sumActiveReservedQuantity(productId, unit);
        int count = reservationRepository.countActiveByProductId(productId);
        return new InventoryAvailability(productId, unit, physical, reserved, count);
    }

    public Map<String, InventoryAvailability> getAvailabilityForProducts(Set<String> productIds) {
        Map<StockKey, StockItemProjection> projections = projectionService.computeStockForProducts(productIds);
        Map<String, InventoryAvailability> result = new LinkedHashMap<>();
        for (Map.Entry<StockKey, StockItemProjection> entry : projections.entrySet()) {
            StockKey key = entry.getKey();
            StockItemProjection proj = entry.getValue();
            double reserved = reservationRepository.sumActiveReservedQuantity(key.productId(), key.unit());
            int count = reservationRepository.countActiveByProductId(key.productId());
            result.put(key.productId(),
                new InventoryAvailability(key.productId(), key.unit(),
                    proj.quantity(), reserved, count));
        }
        return result;
    }

    public double getAvailableQuantity(String productId, String unit) {
        return getAvailability(productId, unit).availableQuantity();
    }
}
