package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.domain.vo.StockKey;
import ch.sghaier.mystocky.inventory.internal.StockItemProjection;
import ch.sghaier.mystocky.inventory.internal.StockProjectionService;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ReservationAvailabilityServiceTest {
    @Test
    void availabilityAggregatesMatchingUnitAcrossStorageLocations() {
        StockProjectionService projection = mock(StockProjectionService.class);
        ReservationRepository reservations = mock(ReservationRepository.class);
        LocalDateTime now = LocalDateTime.now();
        when(projection.computeStockForProducts(Set.of("p1"))).thenReturn(Map.of(
            new StockKey("p1", "STORE-A", "piece"), projection("p1", "STORE-A", "piece", 6, now),
            new StockKey("p1", "STORE-B", "piece"), projection("p1", "STORE-B", "piece", 4, now),
            new StockKey("p1", "STORE-A", "box"), projection("p1", "STORE-A", "box", 9, now),
            new StockKey("p2", "STORE-A", "piece"), projection("p2", "STORE-A", "piece", 100, now)));
        when(reservations.sumActiveReservedQuantity("p1", "piece")).thenReturn(3.0);
        when(reservations.countActiveByProductId("p1")).thenReturn(2);

        InventoryAvailability result = new ReservationAvailabilityService(projection, reservations)
            .getAvailability("p1", "piece");

        assertEquals(10.0, result.physicalQuantity());
        assertEquals(3.0, result.reservedQuantity());
        assertEquals(7.0, result.availableQuantity());
        assertEquals(2, result.reservationCount());
    }

    private static StockItemProjection projection(
            String productId, String locationCode, String unit, double quantity, LocalDateTime timestamp) {
        return new StockItemProjection(productId, locationCode, unit, unit, quantity, timestamp,
            StockItemProjection.ProjectionSource.FULL_REBUILD);
    }
}
