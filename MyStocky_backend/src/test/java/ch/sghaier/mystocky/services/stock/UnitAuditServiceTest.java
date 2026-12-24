package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.dto.audit.DomainUnitAuditReport;
import ch.sghaier.mystocky.dto.audit.HealthStatus;
import ch.sghaier.mystocky.dto.audit.MigrationReadiness;
import ch.sghaier.mystocky.dto.audit.UnitAuditClassification;
import ch.sghaier.mystocky.dto.audit.UnitAuditEntry;
import ch.sghaier.mystocky.dto.audit.UnitSourceAudit;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("UnitAuditService â€” Domain Unit Audit Cercle 1")
class UnitAuditServiceTest {

    @Mock private JpaStockBalanceRepository balanceRepo;
    @Mock private JpaStockMovementRepository movementRepo;
    @Mock private JpaProductUnitRepository productUnitRepo;

    @Test
    @DisplayName("Toutes les sources vides â†’ HEALTHY + READY")
    void emptyAllSources() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of());

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(0, report.overallSummary().total());
        assertEquals(0, report.overallSummary().canonical());
        assertEquals(0, report.overallSummary().normalizable());
        assertEquals(0, report.overallSummary().unknown());
        assertEquals(100.0, report.overallSummary().coveragePercent());
        assertEquals(HealthStatus.HEALTHY, report.overallHealth());
        assertEquals(MigrationReadiness.READY, report.readiness());
        assertEquals(0, report.potentialCollisions());
    }

    @Test
    @DisplayName("StockBalance CANONICAL â†’ agrÃ©gation correcte")
    void balanceCanonical() {
        when(balanceRepo.findAll()).thenReturn(List.of(balance("p1", "L1", "piece", "PIECE", 10.0)));
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of());

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(1, report.overallSummary().total());
        assertEquals(1, report.overallSummary().canonical());
        assertEquals(100.0, report.overallSummary().coveragePercent());
        assertEquals(HealthStatus.HEALTHY, report.overallHealth());

        UnitSourceAudit balanceSource = source(report, "StockBalance");
        assertEquals(1, balanceSource.summary().canonical());
        assertEquals(UnitAuditClassification.CANONICAL, balanceSource.details().get(0).classification());
    }

    @Test
    @DisplayName("StockMovement NORMALIZABLE â†’ comptÃ© comme normalizable")
    void movementNormalizable() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of(movement("m1", "p1", "carton")));
        when(productUnitRepo.findAll()).thenReturn(List.of());

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(1, report.overallSummary().total());
        assertEquals(0, report.overallSummary().canonical());
        assertEquals(1, report.overallSummary().normalizable());
        assertEquals(0.0, report.overallSummary().coveragePercent());
        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
        assertEquals(MigrationReadiness.BLOCKED, report.readiness());

        UnitSourceAudit movementSource = source(report, "StockMovement");
        assertEquals(1, movementSource.summary().normalizable());
        assertEquals("CARTON", movementSource.details().get(0).unitCode());
    }

    @Test
    @DisplayName("StockMovement UNKNOWN â†’ warning + CRITICAL")
    void movementUnknown() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of(movement("m1", "p1", "bidon")));
        when(productUnitRepo.findAll()).thenReturn(List.of());

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(1, report.overallSummary().unknown());
        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
        assertEquals(1, report.warnings().size());
        assertTrue(report.warnings().get(0).contains("StockMovement"));
    }

    @Test
    @DisplayName("ProductUnit NORMALIZABLE + collision detection")
    void productUnitWithCollisions() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        ProductUnitJpa pu1 = productUnit("p1", "Carton");
        ProductUnitJpa pu2 = productUnit("p1", "carton");
        ProductUnitJpa pu3 = productUnit("p2", "kg");
        when(productUnitRepo.findAll()).thenReturn(List.of(pu1, pu2, pu3));

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(3, report.overallSummary().total());
        assertEquals(3, report.overallSummary().normalizable());
        assertEquals(1, report.potentialCollisions()); // p1 has Carton + carton â†’ CARTON collision
        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
    }

    @Test
    @DisplayName("ProductUnit UNKNOWN â†’ warning + CRITICAL")
    void productUnitUnknown() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of(productUnit("p1", "bidon")));

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(1, report.overallSummary().unknown());
        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
        assertTrue(report.warnings().get(0).contains("ProductUnit"));
    }

    @Test
    @DisplayName("MÃ©lange multi-source â†’ KPIs agrÃ©gÃ©s corrects")
    void mixedMultiSource() {
        when(balanceRepo.findAll()).thenReturn(List.of(
                balance("p1", "L1", "piece", "PIECE", 10.0),
                balance("p2", "L2", "carton", null, 5.0),
                balance("p3", "L3", "bidon", null, 2.0)
        ));
        when(movementRepo.findAll()).thenReturn(List.of(
                movement("m1", "p1", "kg"),
                movement("m2", "p2", "bouteille")
        ));
        when(productUnitRepo.findAll()).thenReturn(List.of(
                productUnit("p1", "piece"),
                productUnit("p2", "carton")
        ));

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(7, report.overallSummary().total());
        assertEquals(3, report.overallSummary().canonical());
        assertEquals(4, report.overallSummary().normalizable());
        assertEquals(0, report.overallSummary().unknown());
        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
        assertEquals(MigrationReadiness.BLOCKED, report.readiness());
    }

    @Test
    @DisplayName("Tout CANONICAL â†’ HEALTHY + READY")
    void allCanonical() {
        List<StockBalanceJpa> balances = new ArrayList<>(IntStream.range(0, 1000)
                .mapToObj(i -> balance("p" + i, "L", "piece", "PIECE", 1.0))
                .toList());

        when(balanceRepo.findAll()).thenReturn(balances);
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of());

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(1000, report.overallSummary().total());
        assertEquals(1000, report.overallSummary().canonical());
        assertEquals(100.0, report.overallSummary().coveragePercent());
        assertEquals(HealthStatus.HEALTHY, report.overallHealth());
        assertEquals(MigrationReadiness.READY, report.readiness());
    }

    @Test
    @DisplayName("Balance UNKNOWN + autres saines â†’ BLOCKED")
    void balanceUnknownBlocksMigration() {
        when(balanceRepo.findAll()).thenReturn(List.of(
                balance("p1", "L1", "piece", "PIECE", 10.0),
                balance("p2", "L2", "bidon", null, 5.0)
        ));
        when(movementRepo.findAll()).thenReturn(List.of(
                movement("m1", "p1", "piece")
        ));
        when(productUnitRepo.findAll()).thenReturn(List.of(
                productUnit("p1", "piece")
        ));

        DomainUnitAuditReport report = service().runDomainAudit();

        assertEquals(HealthStatus.CRITICAL, report.overallHealth());
        assertEquals(MigrationReadiness.BLOCKED, report.readiness());
    }

    @Test
    @DisplayName("Aucune collision dans ProductUnit")
    void noCollisions() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of(
                productUnit("p1", "piece"),
                productUnit("p1", "carton"),
                productUnit("p2", "kg")
        ));

        DomainUnitAuditReport report = service().runDomainAudit();
        assertEquals(0, report.potentialCollisions());
    }

    @Test
    @DisplayName("Collision dÃ©tectÃ©e: Carton + carton â†’ CARTON")
    void collisionCartonCarton() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of(
                productUnit("p1", "Carton"),
                productUnit("p1", "carton"),
                productUnit("p1", "CARTON"),
                productUnit("p2", "piece"),
                productUnit("p2", "kg")
        ));

        DomainUnitAuditReport report = service().runDomainAudit();
        assertEquals(1, report.potentialCollisions()); // only (p1, CARTON) has 3 variants
    }

    @Test
    @DisplayName("Collision multi-produit comptÃ©es sÃ©parÃ©ment")
    void collisionMultiProduct() {
        when(balanceRepo.findAll()).thenReturn(List.of());
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of(
                productUnit("p1", "Carton"),
                productUnit("p1", "carton"),
                productUnit("p2", "Carton"),
                productUnit("p2", "carton"),
                productUnit("p2", "CARTON")
        ));

        DomainUnitAuditReport report = service().runDomainAudit();
        assertEquals(2, report.potentialCollisions()); // p1Ã—CARTON + p2Ã—CARTON
    }

    @Test
    @DisplayName("toFormattedText contient les mÃ©triques clÃ©s")
    void formattedTextContainsMetrics() {
        when(balanceRepo.findAll()).thenReturn(List.of(balance("p1", "L1", "piece", "PIECE", 1.0)));
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of());

        String text = service().runDomainAudit().toFormattedText();

        assertTrue(text.contains("Domain Unit Audit Report"));
        assertTrue(text.contains("Readiness"));
        assertTrue(text.contains("StockBalance"));
        assertTrue(text.contains("Coverage"));
    }

    @Test
    @DisplayName("CSV contient les colonnes attendues")
    void csvContainsColumns() {
        when(balanceRepo.findAll()).thenReturn(List.of(balance("p1", "L1", "piece", "PIECE", 1.0)));
        when(movementRepo.findAll()).thenReturn(List.of());
        when(productUnitRepo.findAll()).thenReturn(List.of());

        String csv = service().runDomainAudit().toCsv();

        assertTrue(csv.startsWith("source,productId,entityId,unitName,unitCode,classification"));
        assertTrue(csv.contains("StockBalance,p1,L1,,,CANONICAL"));
    }

    private UnitAuditService service() {
        return new UnitAuditService(balanceRepo, movementRepo, productUnitRepo);
    }

    private static UnitSourceAudit source(DomainUnitAuditReport report, String name) {
        return report.sources().stream().filter(s -> s.sourceName().equals(name)).findFirst().orElseThrow();
    }

    private static StockBalanceJpa balance(String productId, String locationCode, String unitName, String unitCode, double qty) {
        StockBalanceJpa b = new StockBalanceJpa();
        ProductJpa p = new ProductJpa(); p.setId(productId);
        b.setProduct(p);
        StockLocationJpa loc = new StockLocationJpa();
        loc.setCode(locationCode);
        b.setLocation(loc);
        b.setCurrentQuantity(qty);
        b.setCreatedAt(LocalDateTime.now());
        b.setUpdatedAt(LocalDateTime.now());
        return b;
    }

    private static StockMovementJpa movement(String id, String productId, String unite) {
        StockMovementJpa m = new StockMovementJpa();
        m.setId(id);
        ProductJpa p = new ProductJpa(); p.setId(productId);
        m.setProduct(p);
        m.setUnite(unite);
        m.setQuantite(1.0);
        m.setType("ENTREE");
        m.setTimestamp(LocalDateTime.now());
        return m;
    }

    private static ProductUnitJpa productUnit(String productId, String unitName) {
        ProductUnitJpa pu = new ProductUnitJpa();
        ProductJpa p = new ProductJpa(); p.setId(productId);
        pu.setProduct(p);
        pu.setUnitName(unitName);
        pu.setCreatedAt(LocalDateTime.now());
        pu.setUpdatedAt(LocalDateTime.now());
        return pu;
    }
}
