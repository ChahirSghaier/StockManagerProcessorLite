package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.RebuildReport;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockBalanceRebuildServiceTest {

    @Mock private JpaStockBalanceRepository stockBalanceRepository;
    @Mock private JpaStockMovementRepository stockMovementRepository;
    @Mock private JpaProductRepository productRepository;
    @Mock private JpaStockLocationRepository stockLocationRepository;

    private StockBalanceRebuildService rebuildService;
    private StockConsistencyChecker checker;

    private static final ProductJpa PRODUCT = product("p1", "PROD-1");
    private static final ProductJpa PRODUCT2 = product("p2", "PROD-2");
    private static final StockLocationJpa LOCATION = location("STORE-01");
    private static final StockLocationJpa LOCATION2 = location("STORE-02");

    @BeforeEach
    void setUp() {
        org.mockito.Mockito.lenient().when(productRepository.getReferenceById(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            ProductJpa p = new ProductJpa();
            p.setId(id);
            return p;
        });
        checker = new StockConsistencyChecker(
                stockBalanceRepository, stockMovementRepository,
                productRepository, stockLocationRepository);
        rebuildService = new StockBalanceRebuildService(
                stockBalanceRepository, stockMovementRepository,
                productRepository, stockLocationRepository, checker);
    }

    private static ProductJpa product(String id, String sku) {
        ProductJpa p = new ProductJpa();
        p.setId(id);
        p.setSku(sku);
        p.setNom("Product " + id);
        p.setActif(true);
        p.setDateCreation(LocalDateTime.now());
        p.setDateModification(LocalDateTime.now());
        p.setVersion(1);
        return p;
    }

    private static StockLocationJpa location(String code) {
        StockLocationJpa l = new StockLocationJpa();
        l.setId("loc-" + code);
        l.setCode(code);
        l.setLabel(code);
        l.setType(LocationType.STORE);
        l.setActive(true);
        l.setCreatedAt(LocalDateTime.now());
        l.setUpdatedAt(LocalDateTime.now());
        return l;
    }

    private static StockBalanceJpa balance(String productId, String locationCode, String unit, double qty) {
        StockBalanceJpa b = new StockBalanceJpa();
        b.setId((long) (productId + locationCode + unit).hashCode());
        ProductJpa p = new ProductJpa(); p.setId(productId);
        b.setProduct(p);
        StockLocationJpa loc = location(locationCode);
        b.setLocation(loc);
        b.setCurrentQuantity(qty);
        b.setCreatedAt(LocalDateTime.now());
        b.setUpdatedAt(LocalDateTime.now());
        return b;
    }

    private static StockMovementJpa movement(String id, String productId, String type, String source, String dest,
                                              String unit, double qty) {
        StockMovementJpa m = new StockMovementJpa();
        m.setId(id);
        ProductJpa p = new ProductJpa(); p.setId(productId);
        m.setProduct(p);
        m.setType(type);
        if (source != null) {
            StockLocationJpa srcLoc = location(source);
            m.setFromLocation(srcLoc);
        }
        if (dest != null) {
            StockLocationJpa dstLoc = location(dest);
            m.setToLocation(dstLoc);
        }
        m.setUnite(unit);
        m.setQuantite(qty);
        m.setTimestamp(LocalDateTime.now());
        return m;
    }

    @Nested
    class RebuildAll {

        @Test
        void healthyStateShouldProduceNoChanges() {
            StockBalanceJpa b = balance("p1", "STORE-01", "piece", 10.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b), List.of(b));

            RebuildReport report = rebuildService.rebuildAll();

            assertTrue(report.success());
            assertEquals(0, report.balancesCreated());
            assertEquals(0, report.balancesUpdated());
            assertEquals(0, report.balancesDeleted());
            assertEquals(0, report.balancesSkipped());
            assertEquals(0, report.unresolvedIssues().size());
        }

        @Test
        void missingBalanceShouldBeCreated() {
            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockLocationRepository.findByCode("STORE-01")).thenReturn(java.util.Optional.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of());
            rebuildService.rebuildAll();

            ArgumentCaptor<List<StockBalanceJpa>> captor = ArgumentCaptor.forClass(List.class);
            verify(stockBalanceRepository).saveAll(captor.capture());

            List<StockBalanceJpa> saved = captor.getValue();
            assertEquals(1, saved.size());
            assertEquals("p1", saved.get(0).getProductId());
            assertEquals("STORE-01", saved.get(0).getLocationCode());
            assertEquals(10.0, saved.get(0).getCurrentQuantity(), 0.001);
        }

        @Test
        void wrongQuantityShouldBeUpdated() {
            StockBalanceJpa b = balance("p1", "STORE-01", "piece", 5.0);
            StockBalanceJpa after = balance("p1", "STORE-01", "piece", 20.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 20.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b), List.of(after));
            rebuildService.rebuildAll();

            ArgumentCaptor<List<StockBalanceJpa>> captor = ArgumentCaptor.forClass(List.class);
            verify(stockBalanceRepository).saveAll(captor.capture());

            List<StockBalanceJpa> saved = captor.getValue();
            assertEquals(1, saved.size());
            assertEquals(20.0, saved.get(0).getCurrentQuantity(), 0.001);
        }

        @Test
        void orphanBalanceShouldBeDeleted() {
            StockBalanceJpa orphan = balance("p1", "STORE-01", "piece", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of());
            when(stockBalanceRepository.findAll()).thenReturn(List.of(orphan));
            rebuildService.rebuildAll();

            verify(stockBalanceRepository).deleteAll(anyIterable());
        }

        @Test
        void unknownProductShouldBeSkipped() {
            StockBalanceJpa b = balance("p_unknown", "STORE-01", "piece", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p_unknown", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b));
            RebuildReport report = rebuildService.rebuildAll();

            assertEquals(1, report.balancesSkipped());
            assertEquals(1, report.nonRepairableAnomalies());
            assertTrue(report.unresolvedIssues().stream()
                    .anyMatch(i -> "UNKNOWN_PRODUCT".equals(i.type())));
        }

        @Test
        void unknownLocationShouldBeSkipped() {
            StockBalanceJpa b = balance("p1", "UNKNOWN_LOC", "piece", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "UNKNOWN_LOC", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b));
            RebuildReport report = rebuildService.rebuildAll();

            assertEquals(1, report.balancesSkipped());
            assertTrue(report.unresolvedIssues().stream()
                    .anyMatch(i -> "UNKNOWN_LOCATION".equals(i.type())));
        }

        @Test
        void preAndPostScoresShouldReflectImprovement() {
            StockBalanceJpa b = balance("p1", "STORE-01", "piece", 5.0);
            StockBalanceJpa after = balance("p1", "STORE-01", "piece", 20.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 20.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b), List.of(after));
            RebuildReport report = rebuildService.rebuildAll();

            assertEquals(1, report.balancesUpdated());
            assertEquals(0, report.balancesSkipped());
            assertTrue(report.success());
        }

        @Test
        void idempotenceShouldProduceNoChangesOnSecondRun() {
            StockBalanceJpa b = balance("p1", "STORE-01", "piece", 10.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b), List.of(b));
            RebuildReport first = rebuildService.rebuildAll();

            assertEquals(0, first.balancesCreated());
            assertEquals(0, first.balancesUpdated());
            assertEquals(0, first.balancesDeleted());

            RebuildReport second = rebuildService.rebuildAll();

            assertEquals(0, second.balancesCreated());
            assertEquals(0, second.balancesUpdated());
            assertEquals(0, second.balancesDeleted());
            assertTrue(second.success());
        }
    }

    @Nested
    class RebuildProduct {

        @Test
        void shouldDeleteAndRecreateBalancesForProduct() {
            StockBalanceJpa existing = balance("p1", "STORE-01", "piece", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findByProduct_Id("p1")).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(existing));
            RebuildReport report = rebuildService.rebuildProduct("p1");

            verify(stockBalanceRepository).deleteByProduct_Id("p1");
            assertTrue(report.success());
        }

        @Test
        void shouldNotAffectOtherProducts() {
            StockBalanceJpa b1 = balance("p1", "STORE-01", "piece", 5.0);
            StockBalanceJpa b2 = balance("p2", "STORE-02", "kg", 20.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT, PRODUCT2));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION, LOCATION2));
            when(stockMovementRepository.findByProduct_Id("p1")).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b1, b2));
            RebuildReport report = rebuildService.rebuildProduct("p1");

            verify(stockBalanceRepository).deleteByProduct_Id("p1");
            verify(stockBalanceRepository).saveAll(anyIterable());
        }
    }

    @Nested
    class RebuildLocation {

        @Test
        void shouldDeleteAndRecreateBalancesForLocation() {
            StockBalanceJpa b = balance("p1", "STORE-01", "piece", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(PRODUCT));
            when(stockLocationRepository.findAll()).thenReturn(List.of(LOCATION));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)));
            when(stockBalanceRepository.findByLocationCode("STORE-01")).thenReturn(List.of(b));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(b));
            RebuildReport report = rebuildService.rebuildLocation("STORE-01");

            verify(stockBalanceRepository).deleteAll(anyIterable());
            assertTrue(report.success());
        }
    }
}
