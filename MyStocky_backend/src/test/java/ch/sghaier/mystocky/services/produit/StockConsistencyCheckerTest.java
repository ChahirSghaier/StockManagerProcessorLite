package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ConsistencyDrift;
import ch.sghaier.mystocky.dto.produit.ConsistencyIssue;
import ch.sghaier.mystocky.dto.produit.ConsistencyReport;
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
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockConsistencyCheckerTest {

    @Mock private JpaStockBalanceRepository stockBalanceRepository;
    @Mock private JpaStockMovementRepository stockMovementRepository;
    @Mock private JpaProductRepository productRepository;
    @Mock private JpaStockLocationRepository stockLocationRepository;

    private StockConsistencyChecker checker;

    @BeforeEach
    void setUp() {
        checker = new StockConsistencyChecker(
                stockBalanceRepository, stockMovementRepository,
                productRepository, stockLocationRepository);
    }

    private ProductJpa product(String id) {
        ProductJpa p = new ProductJpa();
        p.setId(id);
        p.setSku("SKU-" + id);
        p.setNom("Product " + id);
        p.setActif(true);
        p.setBaseUnit("piece");
        p.setDateCreation(LocalDateTime.now());
        p.setDateModification(LocalDateTime.now());
        p.setVersion(1);
        return p;
    }

    private StockLocationJpa location(String code) {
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

    private StockBalanceJpa balance(String productId, String locationCode, double qty) {
        StockBalanceJpa b = new StockBalanceJpa();
        b.setId((long) (productId + locationCode).hashCode());
        ProductJpa p = new ProductJpa(); p.setId(productId);
        b.setProduct(p);
        b.setLocation(location(locationCode));
        b.setCurrentQuantity(qty);
        b.setCreatedAt(LocalDateTime.now());
        b.setUpdatedAt(LocalDateTime.now());
        return b;
    }

    private StockMovementJpa movement(String id, String productId, String type, String source, String dest,
                                       double qty, LocalDateTime ts) {
        StockMovementJpa m = new StockMovementJpa();
        m.setId(id);
        ProductJpa p = new ProductJpa(); p.setId(productId);
        m.setProduct(p);
        m.setType(type);
        if (source != null) m.setFromLocation(location(source));
        if (dest != null) m.setToLocation(location(dest));
        m.setUnite("piece");
        m.setQuantite(qty);
        m.setTimestamp(ts);
        return m;
    }

    @Nested
    class ComputeExpectedBalances {

        @Test
        void emptyMovementsShouldReturnEmptyMap() {
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of());
            assertTrue(result.isEmpty());
        }

        @Test
        void inMovementShouldAddToDestinationWithSourceFallback() {
            StockMovementJpa m = movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("10").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void inMovementShouldUseSourceWhenDestinationIsNull() {
            StockMovementJpa m = movement("m1", "p1", "IN", "STORE-01", null, 5.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("5").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void initializationMovementShouldAdd() {
            StockMovementJpa m = movement("m1", "p1", "INITIALIZATION", null, "STORE-01", 100.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("100").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void outMovementShouldSubtract() {
            StockMovementJpa m = movement("m1", "p1", "OUT", "STORE-01", null, 3.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("-3").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void transferShouldSubtractSourceAndAddDestination() {
            StockMovementJpa m = movement("m1", "p1", "TRANSFER", "STORE-01", "STORE-02", 7.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("-7").compareTo(result.get("p1|STORE-01")));
            assertEquals(0, new BigDecimal("7").compareTo(result.get("p1|STORE-02")));
        }

        @Test
        void multipleMovementsShouldBeAccumulatedByKey() {
            List<StockMovementJpa> movements = List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now().minusDays(2)),
                    movement("m2", "p1", "OUT", "STORE-01", null, 3.0, LocalDateTime.now().minusDays(1)),
                    movement("m3", "p1", "IN", null, "STORE-01", 5.0, LocalDateTime.now())
            );
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(movements);
            assertEquals(0, new BigDecimal("12").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void differentProductsAndLocationsShouldBeIndependent() {
            List<StockMovementJpa> movements = List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now()),
                    movement("m2", "p2", "IN", null, "STORE-02", 20.0, LocalDateTime.now()),
                    movement("m3", "p1", "OUT", "STORE-01", null, 2.0, LocalDateTime.now())
            );
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(movements);
            assertEquals(0, new BigDecimal("8").compareTo(result.get("p1|STORE-01")));
            assertEquals(0, new BigDecimal("20").compareTo(result.get("p2|STORE-02")));
        }

        @Test
        void movementsAreSortedByTimestampBeforeProcessing() {
            List<StockMovementJpa> movements = List.of(
                    movement("m3", "p1", "OUT", "STORE-01", null, 10.0, LocalDateTime.now()),
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now().minusDays(1)),
                    movement("m2", "p1", "IN", null, "STORE-01", 5.0, LocalDateTime.now().minusHours(12))
            );
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(movements);
            assertEquals(0, new BigDecimal("5").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void nullProductIdShouldBeSkipped() {
            StockMovementJpa m = movement("m1", null, "IN", null, "STORE-01", 10.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertTrue(result.isEmpty());
        }

        @Test
        void nullTypeShouldBeSkipped() {
            StockMovementJpa m = movement("m1", "p1", null, null, "STORE-01", 10.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertTrue(result.isEmpty());
        }

        @Test
        void unknownMovementTypeShouldBeSkipped() {
            StockMovementJpa m = movement("m1", "p1", "ADJUSTMENT", null, "STORE-01", 10.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertTrue(result.isEmpty());
        }

        @Test
        void entryMovementShouldAddToDestination() {
            StockMovementJpa m = movement("m1", "p1", "ENTRY", null, "STORE-01", 8.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("8").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void entryMovementShouldUseSourceWhenDestinationIsNull() {
            StockMovementJpa m = movement("m1", "p1", "ENTRY", "STORE-01", null, 4.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("4").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void exitMovementShouldSubtractFromSource() {
            StockMovementJpa m = movement("m1", "p1", "EXIT", "STORE-01", null, 6.0, LocalDateTime.now());
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(List.of(m));
            assertEquals(0, new BigDecimal("-6").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void entryAndExitShouldBeAccumulated() {
            List<StockMovementJpa> movements = List.of(
                    movement("m1", "p1", "ENTRY", null, "STORE-01", 10.0, LocalDateTime.now().minusDays(1)),
                    movement("m2", "p1", "EXIT", "STORE-01", null, 3.0, LocalDateTime.now())
            );
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(movements);
            assertEquals(0, new BigDecimal("7").compareTo(result.get("p1|STORE-01")));
        }

        @Test
        void entryExitWithInAndOutShouldBeCombined() {
            List<StockMovementJpa> movements = List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now().minusDays(2)),
                    movement("m2", "p1", "ENTRY", null, "STORE-01", 5.0, LocalDateTime.now().minusDays(1)),
                    movement("m3", "p1", "OUT", "STORE-01", null, 3.0, LocalDateTime.now().minusHours(12)),
                    movement("m4", "p1", "EXIT", "STORE-01", null, 2.0, LocalDateTime.now())
            );
            Map<String, BigDecimal> result = StockConsistencyChecker.computeExpectedBalances(movements);
            assertEquals(0, new BigDecimal("10").compareTo(result.get("p1|STORE-01")));
        }
    }

    @Nested
    class CheckHealthy {

        @Test
        void healthyBaseShouldReturnScore100() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 10.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now().minusDays(1))
            ));

            ConsistencyReport report = checker.check();

            assertEquals(0, new BigDecimal("100").compareTo(report.integrityScore()));
            assertEquals("OK", report.status());
            assertEquals(0, report.issues().size());
            assertEquals(0, report.drifts().size());
            assertEquals(1, report.productsChecked());
            assertEquals(1, report.locationsChecked());
            assertEquals(1, report.balancesChecked());
            assertEquals(1, report.movementsReplayed());
        }

        @Test
        void untouchedZeroBalanceWithMovementShouldBeHealthy() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 0.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 5.0, LocalDateTime.now().minusDays(1)),
                    movement("m2", "p1", "OUT", "STORE-01", null, 5.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.check();

            assertEquals("OK", report.status());
            assertTrue(report.drifts().isEmpty());
        }
    }

    @Nested
    class CheckDetectsIssues {

        @Test
        void unknownProductShouldBeDetected() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p2", "STORE-01", 10.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of());

            ConsistencyReport report = checker.check();

            assertEquals(1, report.unknownProducts());
            assertTrue(report.issues().stream().anyMatch(i -> "UNKNOWN_PRODUCT".equals(i.type())));
        }

        @Test
        void unknownLocationShouldBeDetected() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "UNKNOWN_LOC", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of());

            ConsistencyReport report = checker.check();

            assertEquals(1, report.unknownLocations());
            assertTrue(report.issues().stream().anyMatch(i -> "UNKNOWN_LOCATION".equals(i.type())));
        }

        @Test
        void negativeBalanceShouldBeDetected() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", -5.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "OUT", "STORE-01", null, 5.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.check();

            assertEquals(1, report.negativeBalances());
            assertTrue(report.issues().stream().anyMatch(i -> "NEGATIVE_BALANCE".equals(i.type())));
        }

        @Test
        void quantityDriftShouldBeDetected() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 20.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.check();

            assertEquals(1, report.quantityDrifts());
            assertEquals(1, report.drifts().size());
            ConsistencyDrift drift = report.drifts().get(0);
            assertEquals(0, new BigDecimal("5").compareTo(drift.currentQuantity()));
            assertEquals(0, new BigDecimal("20").compareTo(drift.expectedQuantity()));
            assertEquals(0, new BigDecimal("15").compareTo(drift.delta()));
        }

        @Test
        void multipleIssuesAreAggregated() {
            ProductJpa product = product("p1");
            StockLocationJpa magasin = location("MAGASIN");

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(magasin));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(
                    balance("p1", "MAGASIN", -3.0),
                    balance("p2", "STORE", 10.0)
            ));
            when(stockMovementRepository.findAll()).thenReturn(List.of());

            ConsistencyReport report = checker.check();

            assertEquals(1, report.negativeBalances());
            assertEquals(1, report.unknownProducts());
            assertTrue(report.unknownLocations() > 0);
            assertTrue(report.integrityScore().compareTo(BigDecimal.valueOf(100)) < 0);
        }
    }

    @Nested
    class DryRunRebuild {

        @Test
        void healthyBaseShouldReportNoChanges() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 10.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.dryRunRebuild();

            assertEquals(0, report.balancesToCreate());
            assertEquals(0, report.balancesToUpdate());
            assertEquals(0, report.balancesToDelete());
            assertEquals("OK", report.status());
        }

        @Test
        void shouldReportMissingBalanceAsCreate() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of());
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 10.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.dryRunRebuild();

            assertEquals(1, report.balancesToCreate());
            assertEquals(0, report.balancesToUpdate());
            assertEquals(0, report.balancesToDelete());
            assertEquals("WOULD_CHANGE", report.status());
        }

        @Test
        void shouldReportQuantityMismatchAsUpdate() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p1", "IN", null, "STORE-01", 20.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.dryRunRebuild();

            assertEquals(0, report.balancesToCreate());
            assertEquals(1, report.balancesToUpdate());
            assertEquals(0, report.balancesToDelete());
        }

        @Test
        void shouldReportOrphanBalanceAsDelete() {
            ProductJpa product = product("p1");
            StockLocationJpa location = location("STORE-01");
            StockBalanceJpa balance = balance("p1", "STORE-01", 5.0);

            when(productRepository.findAll()).thenReturn(List.of(product));
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(balance));
            when(stockMovementRepository.findAll()).thenReturn(List.of());

            ConsistencyReport report = checker.dryRunRebuild();

            assertEquals(0, report.balancesToCreate());
            assertEquals(0, report.balancesToUpdate());
            assertEquals(1, report.balancesToDelete());
        }

        @Test
        void shouldIgnoreNonRepairableAnomalies() {
            StockLocationJpa location = location("STORE-01");

            when(productRepository.findAll()).thenReturn(List.of());
            when(stockLocationRepository.findAll()).thenReturn(List.of(location));
            when(stockBalanceRepository.findAll()).thenReturn(List.of(
                    balance("p_unknown", "STORE-01", 10.0)
            ));
            when(stockMovementRepository.findAll()).thenReturn(List.of(
                    movement("m1", "p_unknown", "IN", null, "STORE-01", 10.0, LocalDateTime.now())
            ));

            ConsistencyReport report = checker.dryRunRebuild();

            assertTrue(report.issues().stream().anyMatch(i -> "UNKNOWN_PRODUCT".equals(i.type())));
        }
    }
}
