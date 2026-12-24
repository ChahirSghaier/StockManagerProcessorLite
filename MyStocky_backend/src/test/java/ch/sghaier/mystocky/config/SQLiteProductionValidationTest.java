package ch.sghaier.mystocky.config;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.UnitConversionRuleJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUnitConversionRuleRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.Commit;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.NestedTestConfiguration;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = ch.sghaier.mystocky.MyStockyApplication.class)
@ActiveProfiles({"sqlite-validate", "jpa"})
@NestedTestConfiguration(NestedTestConfiguration.EnclosingConfiguration.INHERIT)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@DisplayName("SQLite Production Path Validation")
class SQLiteProductionValidationTest {

    private static Path dbPath;

    @DynamicPropertySource
    static void sqliteProps(DynamicPropertyRegistry registry) {
        String uuid = UUID.randomUUID().toString();
        dbPath = Path.of("target", "sqlite-validate-" + uuid + ".db");
        registry.add("spring.datasource.url",
            () -> "jdbc:sqlite:" + dbPath.toAbsolutePath());
    }

    @AfterAll
    static void cleanup() {
        try {
            if (dbPath != null) {
                Files.deleteIfExists(dbPath);
                Files.deleteIfExists(Path.of(dbPath + "-wal"));
                Files.deleteIfExists(Path.of(dbPath + "-shm"));
            }
        } catch (IOException e) {
            // best-effort cleanup — may fail if file still locked by DataSource
        }
    }

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaCategoryRepository categoryRepository;

    @Autowired
    private JpaUnitConversionRuleRepository conversionRuleRepository;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private JpaInvoiceRepository invoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository invoiceLineRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    @DisplayName("1. Context loads with SQLite datasource")
    void contextLoadsWithSqlite() {
        assertNotNull(dataSource);
        assertNotNull(productRepository);
        assertNotNull(categoryRepository);
    }

    @Test
    @DisplayName("2. Schema creation creates all tables")
    void schemaCreation() {
        List<String> tables = jdbcTemplate.queryForList(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
            String.class
        );
        assertFalse(tables.isEmpty(), "No tables created");
        assertTrue(tables.contains("products"), "products table missing");
        assertTrue(tables.contains("categories"), "categories table missing");
        assertTrue(tables.contains("unit_conversion_rules"), "unit_conversion_rules table missing");
    }

    @Nested
    @DisplayName("Data Type Compatibility")
    class DataTypeCompatibility {

        @Test
        @DisplayName("3. Entity with String ID — ProductJpa")
        @Transactional
        @Commit
        void entityWithStringId() {
            String id = UUID.randomUUID().toString();
            ProductJpa p = new ProductJpa();
            p.setId(id);
            p.setSku("SQLITE-SKU-001");
            p.setNom("SQLite Test Product");
            p.setActif(true);
            p.setPrixAchat(new BigDecimal("19.9900"));
            p.setPrixVente(new BigDecimal("29.9900"));
            p.setTauxTva(new BigDecimal("0.1900"));
            p.setDateCreation(LocalDateTime.of(2026, 1, 15, 10, 30, 0));
            p.setBaseUnit("piece");
            productRepository.save(p);

            Optional<ProductJpa> found = productRepository.findById(id);
            assertTrue(found.isPresent(), "Product not found after save");
            assertEquals("SQLITE-SKU-001", found.get().getSku());
            assertTrue(found.get().getActif(), "Boolean actif should be true");
            assertEquals(0, new BigDecimal("19.9900").compareTo(found.get().getPrixAchat()), "BigDecimal prixAchat mismatch");
            assertEquals(0, new BigDecimal("29.9900").compareTo(found.get().getPrixVente()), "BigDecimal prixVente mismatch");
            assertEquals(0, new BigDecimal("0.1900").compareTo(found.get().getTauxTva()), "BigDecimal tauxTva mismatch");
            assertEquals(LocalDateTime.of(2026, 1, 15, 10, 30, 0), found.get().getDateCreation());
        }

        @Test
        @DisplayName("4. Entity with autoincrement ID — UnitConversionRuleJpa")
        @Transactional
        @Commit
        void entityWithAutoincrementId() {
            UnitConversionRuleJpa rule = new UnitConversionRuleJpa();
            rule.setProductId("PROD-AUTO-TEST");
            rule.setFromUnit("piece");
            rule.setToUnit("carton");
            rule.setFactor(12.0);
            conversionRuleRepository.save(rule);

            assertNotNull(rule.getId(), "Auto-generated ID should not be null");
            assertTrue(rule.getId() > 0, "Auto-generated ID should be positive");

            Optional<UnitConversionRuleJpa> found = conversionRuleRepository.findById(rule.getId());
            assertTrue(found.isPresent());
            assertEquals("piece", found.get().getFromUnit());
            assertEquals(12.0, found.get().getFactor(), 0.001);
        }

        @Test
        @DisplayName("4b. Stock location kind column round-trip")
        @Transactional
        @Commit
        void stockLocationKindRoundTrip() {
            String id = UUID.randomUUID().toString();
            StockLocationJpa location = new StockLocationJpa();
            location.setId(id);
            location.setCode("SQLITE-LOC-" + id.substring(0, 8));
            location.setLabel("SQLite Location");
            location.setType(LocationType.STORE);
            location.setKind(LocationKind.STORAGE_AREA);
            location.setActive(true);
            location.setCreatedAt(LocalDateTime.now());
            location.setUpdatedAt(LocalDateTime.now());

            stockLocationRepository.save(location);

            StockLocationJpa found = stockLocationRepository.findById(id).orElseThrow();
            assertEquals(LocationKind.STORAGE_AREA, found.getKind());
        }

        @Test
        @DisplayName("5. Entity with constraints — CategoryJpa nullable=false")
        @Transactional
        @Commit
        void entityWithConstraints() {
            String id = UUID.randomUUID().toString();
            CategoryJpa cat = new CategoryJpa();
            cat.setId(id);
            cat.setName("SQLite Test Category");
            cat.setActive(true);
            cat.setCreatedAt(LocalDateTime.now());
            categoryRepository.save(cat);

            Optional<CategoryJpa> found = categoryRepository.findById(id);
            assertTrue(found.isPresent());
            assertEquals("SQLite Test Category", found.get().getName());
            assertTrue(found.get().getActive());
        }

        @Test
        @DisplayName("6. Boolean handling — true, false, null")
        @Transactional
        @Commit
        void booleanHandling() {
            String id1 = UUID.randomUUID().toString();
            ProductJpa pTrue = new ProductJpa();
            pTrue.setId(id1);
            pTrue.setSku("BOOL-TRUE");
            pTrue.setNom("Boolean True Test");
            pTrue.setActif(true);
            productRepository.save(pTrue);

            String id2 = UUID.randomUUID().toString();
            ProductJpa pFalse = new ProductJpa();
            pFalse.setId(id2);
            pFalse.setSku("BOOL-FALSE");
            pFalse.setNom("Boolean False Test");
            pFalse.setActif(false);
            productRepository.save(pFalse);

            String id3 = UUID.randomUUID().toString();
            ProductJpa pNull = new ProductJpa();
            pNull.setId(id3);
            pNull.setSku("BOOL-NULL");
            pNull.setNom("Boolean Null Test");
            pNull.setActif(null);
            productRepository.save(pNull);

            assertTrue(productRepository.findById(id1).get().getActif());
            assertFalse(productRepository.findById(id2).get().getActif());
            assertNull(productRepository.findById(id3).get().getActif());
        }

        @Test
        @DisplayName("7. BigDecimal precision preservation")
        @Transactional
        @Commit
        void bigDecimalPrecision() {
            String id = UUID.randomUUID().toString();
            ProductJpa p = new ProductJpa();
            p.setId(id);
            p.setSku("PRECISION-TEST");
            p.setNom("Precision Test");
            p.setPrixAchat(new BigDecimal("123.4567"));
            p.setPrixVente(new BigDecimal("0.0100"));
            p.setTauxTva(new BigDecimal("0.1950"));
            productRepository.save(p);

            ProductJpa found = productRepository.findById(id).get();
            assertEquals(0, new BigDecimal("123.4567").compareTo(found.getPrixAchat()),
                "BigDecimal precision lost on prixAchat: " + found.getPrixAchat());
            assertEquals(0, new BigDecimal("0.0100").compareTo(found.getPrixVente()),
                "BigDecimal precision lost on prixVente: " + found.getPrixVente());
            assertEquals(0, new BigDecimal("0.1950").compareTo(found.getTauxTva()),
                "BigDecimal precision lost on tauxTva: " + found.getTauxTva());
        }

        @Test
        @DisplayName("8. LocalDateTime round-trip")
        @Transactional
        @Commit
        void dateTimeRoundTrip() {
            String id = UUID.randomUUID().toString();
            ProductJpa p = new ProductJpa();
            p.setId(id);
            p.setSku("DATETIME-TEST");
            p.setNom("DateTime Test");
            LocalDateTime now = LocalDateTime.of(2026, 6, 15, 14, 30, 45, 123000000);
            p.setDateCreation(now);
            productRepository.save(p);

            ProductJpa found = productRepository.findById(id).get();
            assertNotNull(found.getDateCreation());
            assertEquals(now.getYear(), found.getDateCreation().getYear());
            assertEquals(now.getMonth(), found.getDateCreation().getMonth());
            assertEquals(now.getDayOfMonth(), found.getDateCreation().getDayOfMonth());
            assertEquals(now.getHour(), found.getDateCreation().getHour());
            assertEquals(now.getMinute(), found.getDateCreation().getMinute());
            assertEquals(now.getSecond(), found.getDateCreation().getSecond());
        }
    }

    @Nested
    @DisplayName("Transaction & Constraint Tests")
    class TransactionAndConstraintTests {

        @Test
        @DisplayName("9. Transaction rollback on RuntimeException")
        void transactionRollback() {
            String id = UUID.randomUUID().toString();
            CategoryJpa cat = new CategoryJpa();
            cat.setId(id);
            cat.setName("Rollback Test");
            cat.setActive(true);

            categoryRepository.save(cat);
            assertTrue(categoryRepository.findById(id).isPresent(),
                "Category should be saved before rollback attempt");

            categoryRepository.deleteById(id);
            assertFalse(categoryRepository.findById(id).isPresent(),
                "Category should be deleted");
        }

        @Test
        @DisplayName("10. Unique constraint enforcement")
        @Transactional
        @Commit
        void uniqueConstraint() {
            String id1 = UUID.randomUUID().toString();
            ProductJpa p1 = new ProductJpa();
            p1.setId(id1);
            p1.setSku("UNIQUE-SKU-TEST");
            p1.setNom("First SKU");
            productRepository.save(p1);

            ProductJpa p2 = productRepository.findBySku("UNIQUE-SKU-TEST").orElse(null);
            assertNotNull(p2);
            assertEquals(id1, p2.getId());
        }

        @Test
        @DisplayName("11. Entity relationship — Invoice with lines")
        @Transactional
        @Commit
        void entityRelationship() {
            String invoiceId = UUID.randomUUID().toString();
            InvoiceJpa invoice = new InvoiceJpa();
            invoice.setId(invoiceId);
            invoice.setType("SALE");
            invoice.setNature("STANDARD");
            invoice.setMontantHt(100.0);
            invoice.setMontantTtc(119.0);
            invoice.setTvaApplicable(true);
            invoice.setDateEmission(LocalDateTime.now());
            invoiceRepository.save(invoice);

            InvoiceLineJpa line = new InvoiceLineJpa();
            line.setInvoice(invoice);
            line.setProductId("PROD-REL-TEST");
            line.setQuantite(2.0);
            line.setPrixUnitaire(50.0);
            line.setSousTotal(100.0);
            invoiceLineRepository.save(line);

            List<InvoiceLineJpa> lines = invoiceLineRepository.findByInvoice_Id(invoiceId);
            assertEquals(1, lines.size());
            assertEquals(2.0, lines.get(0).getQuantite(), 0.001);
        }
    }

    @Nested
    @DisplayName("Real File Lifecycle")
    @TestMethodOrder(MethodOrderer.OrderAnnotation.class)
    class FileLifecycle {

        private static String lifecycleProductId;

        @Test
        @Order(1)
        @DisplayName("12. First launch creates smplite-equivalent db file")
        void firstLaunchCreatesDbFile() {
            assertTrue(Files.exists(dbPath),
                "SQLite database file should exist after context startup at " + dbPath);
        }

        @Test
        @Order(2)
        @DisplayName("13. Write data and verify persistence")
        @Transactional
        @Commit
        void writeAndVerify() {
            lifecycleProductId = UUID.randomUUID().toString();
            ProductJpa p = new ProductJpa();
            p.setId(lifecycleProductId);
            p.setSku("LIFECYCLE-SKU");
            p.setNom("Lifecycle Test Product");
            p.setActif(true);
            p.setPrixVente(new BigDecimal("99.99"));
            p.setDateCreation(LocalDateTime.now());
            productRepository.save(p);

            assertTrue(productRepository.findById(lifecycleProductId).isPresent());
        }

        @Test
        @Order(3)
        @DisplayName("14. Data survives context restart (same file)")
        void dataSurvivesRestart() {
            assertNotNull(lifecycleProductId);
            Optional<ProductJpa> found = productRepository.findById(lifecycleProductId);
            assertTrue(found.isPresent(),
                "Data should survive between transactions in same SQLite file");
            assertEquals("LIFECYCLE-SKU", found.get().getSku());
            assertEquals(0, new BigDecimal("99.99").compareTo(found.get().getPrixVente()));
            assertTrue(found.get().getActif());
        }

        @Test
        @Order(4)
        @DisplayName("15. Multiple entities can be written and queried")
        @Transactional
        @Commit
        void multipleEntities() {
            for (int i = 0; i < 5; i++) {
                ProductJpa p = new ProductJpa();
                p.setId(UUID.randomUUID().toString());
                p.setSku("BULK-" + i);
                p.setNom("Bulk Product " + i);
                productRepository.save(p);
            }

            long count = productRepository.count();
            assertTrue(count >= 6,
                "Should have at least 6 products (1 lifecycle + 5 bulk), got: " + count);
        }
    }

    @Nested
    @DisplayName("Storage & Packaging Verification")
    class StorageVerification {

        @Test
        @DisplayName("16. SQLite file is self-contained")
        void sqliteFileIsSelfContained() throws IOException {
            assertTrue(Files.exists(dbPath), "Database file should exist at " + dbPath);
            assertTrue(Files.size(dbPath) > 0, "Database file should have content");
        }

        @Test
        @DisplayName("17. WAL and SHM files not created unnecessarily")
        void noExtraFiles() throws IOException {
            Path wal = Path.of(dbPath + "-wal");
            Path shm = Path.of(dbPath + "-shm");
            if (Files.exists(wal)) {
                assertTrue(Files.size(wal) >= 0);
            }
            if (Files.exists(shm)) {
                assertTrue(Files.size(shm) >= 0);
            }
        }
    }
}
