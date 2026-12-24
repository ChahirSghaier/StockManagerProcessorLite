package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class StockMovementFactoryTest {

    @Test
    void transferShouldInferQuantityFromLocationDeltaWhenMissingInRequest() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("prod-1");
        jpa.setSku("SKU-1");

        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("u")
                .operationType("TRANSFER")
                .localisation("WAREHOUSE_A")
                .destination("WAREHOUSE_B")
                .build();

        StockInfo before = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .quantitesParLocalisation(locationMap(new BigDecimal("10"), new BigDecimal("1")))
                .build();

        StockInfo after = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .quantitesParLocalisation(locationMap(new BigDecimal("6"), new BigDecimal("5")))
                .build();

        StockMovementCommand movement = StockMovementFactory.from(jpa, request, before, after, "user-1", null);

        assertEquals(MovementType.TRANSFER, movement.getType());
        assertEquals(0, movement.getQuantite().compareTo(new BigDecimal("4")));
        assertEquals("WAREHOUSE_A", movement.getLocalisationSource());
        assertEquals("WAREHOUSE_B", movement.getLocalisationDestination());
    }

    @Test
    void positiveDeltaShouldCreateInMovement() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("prod-2");
        jpa.setSku("SKU-2");

        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("l")
                .quantiteDelta(new BigDecimal("3"))
                .localisation("WAREHOUSE_A")
                .build();

        StockInfo before = StockInfo.builder()
                .unite("l")
                .localisation("WAREHOUSE_A")
                .build();

        StockInfo after = StockInfo.builder()
                .unite("l")
                .localisation("WAREHOUSE_A")
                .build();

        StockMovementCommand movement = StockMovementFactory.from(jpa, request, before, after, "user-1", null);

        assertEquals(MovementType.IN, movement.getType());
        assertEquals(0, movement.getQuantite().compareTo(new BigDecimal("3")));
    }

    @Test
    void positiveDeltaShouldFallBackToBeforeLocationWhenRequestLocationMissing() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("prod-3");
        jpa.setSku("SKU-3");

        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("u")
                .quantiteDelta(new BigDecimal("2"))
                .build();

        StockInfo before = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .build();

        StockInfo after = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .build();

        StockMovementCommand movement = StockMovementFactory.from(jpa, request, before, after, "user-1", null);

        assertEquals(MovementType.IN, movement.getType());
        assertEquals("WAREHOUSE_A", movement.getLocalisationDestination());
        assertNotNull(movement.getLocalisationDestination());
    }

    @Test
    void negativeDeltaShouldFallBackToBeforeLocationWhenRequestLocationMissing() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("prod-4");
        jpa.setSku("SKU-4");

        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("u")
                .quantiteDelta(new BigDecimal("-1"))
                .build();

        StockInfo before = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .quantitesParLocalisation(locationMap(new BigDecimal("2"), new BigDecimal("1")))
                .build();

        StockInfo after = StockInfo.builder()
                .unite("u")
                .localisation("WAREHOUSE_A")
                .quantitesParLocalisation(locationMap(new BigDecimal("1"), new BigDecimal("1")))
                .build();

        StockMovementCommand movement = StockMovementFactory.from(jpa, request, before, after, "user-1", null);

        assertEquals(MovementType.OUT, movement.getType());
        assertEquals("WAREHOUSE_A", movement.getLocalisationSource());
        assertNotNull(movement.getLocalisationSource());
    }

    private Map<String, BigDecimal> locationMap(BigDecimal warehouseA, BigDecimal warehouseB) {
        Map<String, BigDecimal> locations = new LinkedHashMap<>();
        locations.put("WAREHOUSE_A", warehouseA);
        locations.put("WAREHOUSE_B", warehouseB);
        return locations;
    }
}

