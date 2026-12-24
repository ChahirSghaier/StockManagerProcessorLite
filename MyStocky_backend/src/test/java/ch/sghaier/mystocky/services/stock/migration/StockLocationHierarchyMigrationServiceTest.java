package ch.sghaier.mystocky.services.stock.migration;

import ch.sghaier.mystocky.services.stock.StockLocationPolicy;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@ExtendWith(MockitoExtension.class)
class StockLocationHierarchyMigrationServiceTest {

    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository stockLocationRepo;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository stockBalanceRepo;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository stockMovementRepo;

    private StockLocationHierarchyMigrationService service;

    @BeforeEach
    void setUp() {
        service = new StockLocationHierarchyMigrationService(
                stockLocationRepo, stockBalanceRepo, stockMovementRepo, new StockLocationPolicy());
    }

    @Nested
    class Store {
        @Test
        void storeHasNoParent() {
            StockLocationJpa store = location("MAGASIN-01", "STORE", null);
            var result = service.analyzeLocation(store, List.of(), Map.of());
            assertEquals("STORE", result.detectedType());
            assertEquals(MigrationDecision.CERTAIN, result.decision());
            assertNull(result.assignedParent());
        }
    }

    @Nested
    class Custom {
        @Test
        void customWithSingleStore_isHeuristic() {
            StockLocationJpa store = location("MAGASIN-01", "STORE", null);
            StockLocationJpa custom = location("RAYON-01", "CUSTOM", null);

            var result = service.analyzeLocation(custom, List.of(store), Map.of("MAGASIN-01", 10));

            assertEquals(MigrationDecision.HEURISTIC, result.decision());
            assertNull(result.assignedParent());
            assertEquals("MAGASIN-01", result.candidates().get(0).parentCode());
        }

        @Test
        void customWithoutStore_isFailed() {
            StockLocationJpa custom = location("RAYON-01", "CUSTOM", null);
            var result = service.analyzeLocation(custom, List.of(), Map.of());
            assertEquals(MigrationDecision.FAILED, result.decision());
            assertNull(result.assignedParent());
        }

        @Test
        void customWithMultipleStores_isScoredByActivity() {
            StockLocationJpa storeA = location("MAGASIN-01", "STORE", null);
            StockLocationJpa storeB = location("MAGASIN-02", "STORE", null);
            StockLocationJpa custom = location("RAYON-01", "CUSTOM", null);

            Map<String, Integer> activity = Map.of("MAGASIN-01", 100, "MAGASIN-02", 10);

            var result = service.analyzeLocation(custom, List.of(storeA, storeB), activity);

            assertEquals(MigrationDecision.HEURISTIC, result.decision());
            assertNull(result.assignedParent());
            assertTrue(result.candidates().get(0).score() >= result.candidates().get(1).score());
        }
    }

    @Nested
    class Reserve {
        @Test
        void reserveWithSingleStore_isHeuristic() {
            StockLocationJpa store = location("MAGASIN-01", "STORE", null);
            StockLocationJpa depot = location("DEPOT-01", "RESERVE", null);

            var result = service.analyzeLocation(depot, List.of(store), Map.of("MAGASIN-01", 3));

            assertEquals(MigrationDecision.HEURISTIC, result.decision());
            assertEquals(1, result.candidates().size());
        }
    }

    @Nested
    class Vehicle {
        @Test
        void vehicleHasNoParent() {
            StockLocationJpa transit = location("TRANSIT-01", "VEHICLE", null);
            var result = service.analyzeLocation(transit, List.of(), Map.of());
            assertEquals(MigrationDecision.CERTAIN, result.decision());
            assertNull(result.assignedParent());
        }
    }

    @Nested
    class UnknownType {
        @Test
        void nullType_isFailed() {
            StockLocationJpa noType = location("NOTYPED-01", null, null);
            var result = service.analyzeLocation(noType, List.of(), Map.of());
            assertEquals(MigrationDecision.FAILED, result.decision());
        }
    }

    @Nested
    class Report {
        @Test
        void runDryRunWithNoLocations_returnsEmptyReport() {
            var report = MigrationReport.create(List.of(), List.of());
            assertEquals(0, report.summary().total());
            assertEquals(0.0, report.summary().failRate(), 0.001);
        }

        @Test
        void reportJson_isWellFormed() {
            var r1 = new LocationMigrationResult("MAGASIN-01", "STORE", List.of(), MigrationDecision.CERTAIN, null);
            var r2 = new LocationMigrationResult("RAYON-01", "CUSTOM",
                    List.of(new ParentCandidate("MAGASIN-01", 1.0, "unique STORE")),
                    MigrationDecision.CERTAIN, "MAGASIN-01");
            var report = MigrationReport.create(List.of(r1, r2), List.of());

            String json = report.toJson();
            assertTrue(json.contains("\"runId\":"));
            assertTrue(json.contains("\"summary\":"));
            assertTrue(json.contains("\"results\":"));
            assertTrue(json.contains("\"total\": 2"));
            assertTrue(json.contains("\"certain\": 2"));
        }

        @Test
        void reportCsv_hasHeaderAndRows() {
            var r1 = new LocationMigrationResult("MAGASIN-01", "STORE", List.of(), MigrationDecision.CERTAIN, null);
            var report = MigrationReport.create(List.of(r1), List.of());

            String csv = report.toCsv();
            assertTrue(csv.startsWith("code,type,status,parent,score,reason\n"));
            assertTrue(csv.contains("MAGASIN-01,STORE,CERTAIN"));
        }
    }

    private static StockLocationJpa location(String code, String type, StockLocationJpa parent) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type != null ? LocationType.valueOf(type) : null);
        loc.setParent(parent);
        loc.setActive(true);
        loc.setDisplayOrder(0);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }
}
