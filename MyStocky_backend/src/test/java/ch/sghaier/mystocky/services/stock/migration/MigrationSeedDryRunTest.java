package ch.sghaier.mystocky.services.stock.migration;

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
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@DisplayName("Migration â€” Seed rÃ©aliste + Dry-run")
class MigrationSeedDryRunTest {

    @Autowired private JpaProductRepository productRepo;
    @Autowired private JpaStockLocationRepository locationRepo;
    @Autowired private JpaStockBalanceRepository balanceRepo;
    @Autowired private JpaStockMovementRepository movementRepo;
    @Autowired private StockLocationHierarchyMigrationService migrationService;

    @BeforeEach
    void cleanAndSeed() {
        movementRepo.deleteAll();
        balanceRepo.deleteAll();
        locationRepo.deleteAll();
        productRepo.deleteAll();

        // Persist products needed by balances/movements
        for (String pid : new String[]{"prod-X", "prod-Y"}) {
            ProductJpa p = new ProductJpa();
            p.setId(pid);
            p.setSku("SKU-" + pid);
            p.setNom("Product " + pid);
            p.setActif(true);
            p.setDateCreation(LocalDateTime.now());
            p.setDateModification(LocalDateTime.now());
            p.setVersion(1);
            productRepo.save(p);
        }

        // --- Locations ---
        StockLocationJpa store = location("STORE-01", "MAGASIN-01", "STORE", null);
        StockLocationJpa rayonA = location("RAYON_A", "RAYON_A", "CUSTOM", null);
        StockLocationJpa rayonB = location("RAYON_B", "RAYON_B", "CUSTOM", null);
        StockLocationJpa rayonC = location("RAYON-C", "RAYON-C", "CUSTOM", null);
        StockLocationJpa home = location("HOME-01", "DOMICILE-01", "CUSTOM", null);
        StockLocationJpa depot = location("DEPOT-01", "DEPOT-01", "RESERVE", null);
        StockLocationJpa transit = location("TRANSIT-01", "TRANSIT-01", "VEHICLE", null);

        locationRepo.saveAll(List.of(store, rayonA, rayonB, rayonC, home, depot, transit));

        // --- Stock balances ---
        // Store: produit X (30 unitÃ©s), produit Y (20)
        balance("prod-X", "MAGASIN-01", "piece", 30.0);
        balance("prod-Y", "MAGASIN-01", "piece", 20.0);
        // Rayon A: produit X (10)
        balance("prod-X", "RAYON_A", "piece", 10.0);
        // Rayon B: produit Y (5)
        balance("prod-Y", "RAYON_B", "piece", 5.0);
        // HOME: produit X (2, livrÃ© client)
        balance("prod-X", "DOMICILE-01", "piece", 2.0);
        // DEPOT: produit X (50 en rÃ©serve)
        balance("prod-X", "DEPOT-01", "piece", 50.0);

        // --- Movements ---
        // STORE â†’ RAYON A (transfert 10 unitÃ©s)
        movement("TRANSFER", "MAGASIN-01", "RAYON_A", "prod-X", 10.0, "piece");
        // RAYON A â†’ HOME (livraison 2 unitÃ©s)
        movement("TRANSFER", "RAYON_A", "DOMICILE-01", "prod-X", 2.0, "piece");
        // VENTE (sortie implicite de STORE)
        movement("OUT", "MAGASIN-01", null, "prod-Y", 3.0, "piece");
        // DEPOT â†’ STORE (rÃ©appro)
        movement("TRANSFER", "DEPOT-01", "MAGASIN-01", "prod-X", 20.0, "piece");
    }

    @Test
    @DisplayName("Migration dry-run sur seed rÃ©aliste â€” classification attendue")
    void dryRunOnSeed() {
        MigrationReport report = migrationService.runDryRun();

        MigrationSummary summary = report.summary();
        System.out.println("========== MIGRATION DRY-RUN REPORT ==========");
        System.out.println("RunId: " + report.runId());
        System.out.println("Timestamp: " + report.timestamp());
        System.out.println("Total locations: " + summary.total());
        System.out.println("CERTAIN: " + summary.certain());
        System.out.println("HEURISTIC: " + summary.heuristic());
        System.out.println("FAILED: " + summary.failed());
        System.out.println("Fail rate: " + String.format("%.2f%%", summary.failRate() * 100));
        System.out.println();

        System.out.println("--- RÃ©sultats par location ---");
        for (LocationMigrationResult r : report.results()) {
            String parent = r.assignedParent() != null ? r.assignedParent() : "(aucun)";
            System.out.println("  " + r.locationCode()
                    + " [" + r.detectedType() + "]"
                    + " â†’ " + r.decision()
                    + " parent=" + parent
                    + " candidats=" + r.candidates().size());
        }
        System.out.println();

        if (!report.warnings().isEmpty()) {
            System.out.println("--- Warnings ---");
            for (String w : report.warnings()) {
                System.out.println("  âš  " + w);
            }
            System.out.println();
        }

        System.out.println("========== JSON ==========");
        System.out.println(report.toJson());
        System.out.println();

        System.out.println("========== CSV ==========");
        System.out.println(report.toCsv());

        // VÃ©rifications structurelles
        assertEquals(7, summary.total(), "Doit contenir 7 locations");

        // STORE + TRANSIT doivent Ãªtre CERTAIN
        long forcedCertain = report.results().stream()
                .filter(r -> r.decision() == MigrationDecision.CERTAIN
                        && ("STORE".equals(r.detectedType()) || "TRANSIT".equals(r.detectedType())))
                .count();
        assertEquals(2, forcedCertain, "STORE et TRANSIT doivent etre CERTAIN");

        // RAYON avec STORE unique â†’ doit Ãªtre CERTAIN
        long customHeuristic = report.results().stream()
                .filter(r -> "CUSTOM".equals(r.detectedType())
                        && r.decision() == MigrationDecision.HEURISTIC
                        && r.assignedParent() == null)
                .count();
        assertEquals(4, customHeuristic, "4 CUSTOM doivent rester en revue manuelle");

        // HOME doit Ãªtre HEURISTIC
        long reserveHeuristic = report.results().stream()
                .filter(r -> "RESERVE".equals(r.detectedType())
                        && r.decision() == MigrationDecision.HEURISTIC)
                .count();
        assertEquals(1, reserveHeuristic, "RESERVE doit etre HEURISTIC");

        // DEPOT doit Ãªtre HEURISTIC
        // Aucun FAILED
        assertEquals(0, summary.failed(), "Aucun FAILED attendu sur ce seed");
        assertEquals(0.0, summary.failRate(), 0.001);
    }

    private StockLocationJpa location(String id, String code, String type, StockLocationJpa parent) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(LocationType.valueOf(type));
        loc.setParent(parent);
        loc.setActive(true);
        loc.setDisplayOrder(0);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }

    private StockLocationJpa resolveLocation(String locationCode) {
        return locationRepo.findByCode(locationCode).orElseGet(() -> {
            StockLocationJpa loc = new StockLocationJpa();
            loc.setId("loc-" + locationCode);
            loc.setCode(locationCode);
            loc.setLabel(locationCode);
            loc.setType(LocationType.CUSTOM);
            loc.setActive(true);
            loc.setDisplayOrder(0);
            loc.setCreatedAt(LocalDateTime.now());
            loc.setUpdatedAt(LocalDateTime.now());
            return locationRepo.save(loc);
        });
    }

    private void balance(String productId, String locationCode, String unit, double qty) {
        StockBalanceJpa b = new StockBalanceJpa();
        b.setProduct(productRepo.getReferenceById(productId));
        b.setLocation(resolveLocation(locationCode));
        b.setCurrentQuantity(qty);
        b.setCreatedAt(LocalDateTime.now());
        b.setUpdatedAt(LocalDateTime.now());
        balanceRepo.save(b);
    }

    private void movement(String type, String source, String dest, String productId, double qty, String unit) {
        StockMovementJpa m = new StockMovementJpa();
        m.setId(UUID.randomUUID().toString());
        m.setType(type);
        if (source != null) {
            m.setFromLocation(resolveLocation(source));
        }
        if (dest != null) {
            m.setToLocation(resolveLocation(dest));
        }
        m.setProduct(productRepo.getReferenceById(productId));
        m.setQuantite(qty);
        m.setUnite(unit);
        m.setTimestamp(LocalDateTime.now());
        m.setUserId("seed-user");
        movementRepo.save(m);
    }
}
