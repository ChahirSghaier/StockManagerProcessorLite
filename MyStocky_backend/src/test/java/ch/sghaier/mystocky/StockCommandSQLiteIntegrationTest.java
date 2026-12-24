package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.services.BaseUnitMigrationService;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsCommand;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.io.DefaultResourceLoader;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "spring.datasource.hikari.connection-init-sql=PRAGMA busy_timeout=5000",
        "JWT_SECRET=s19-stock-command-test-key"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StockCommandSQLiteIntegrationTest {
    private static Path databasePath;
    private String triggerName;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-stock-command-" + UUID.randomUUID() + ".db").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "2");
    }

    @AfterAll
    void closeAndDeleteTemporaryDatabase() {
        dataSource.close();
        if (databasePath == null) return;
        try {
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException e) {
            throw new IllegalStateException("Could not delete temporary stock-command SQLite database", e);
        }
    }

    @AfterEach
    void removeFailureTrigger() {
        if (triggerName != null) jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + triggerName);
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private HikariDataSource dataSource;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaProductUnitRepository productUnits;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private LocationFactory locationFactory;
    @Autowired private BaseUnitMigrationService baseUnitMigrationService;
    @Autowired private ConfigureProductUnitsUseCase configureProductUnitsUseCase;
    @Autowired private PlatformTransactionManager transactionManager;
    @MockBean private CurrentUserProvider currentUserProvider;

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void httpMutationsWriteMovementAndBalancesToTemporarySqlite() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();

        JsonNode entry = json(postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":12,"unit":"piece",
                 "reason":"A3 entry"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.movementId").isNotEmpty()));
        String entryMovementId = entry.path("movementId").asText();
        assertMovement(entryMovementId, fixture.productId(), "ENTRY", 12.0);
        assertBalance(fixture.productId(), fixture.sourceCode(), 12.0);

        JsonNode exit = json(postJson("/api/stock/exit", """
                {"productId":"%s","locationCode":"%s","quantity":2,"unit":"piece",
                 "reason":"A3 exit"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.movementId").isNotEmpty()));
        assertMovement(exit.path("movementId").asText(), fixture.productId(), "EXIT", 2.0);
        assertBalance(fixture.productId(), fixture.sourceCode(), 10.0);

        JsonNode transfer = json(postJson("/api/stock/transfer", """
                {"productId":"%s","sourceLocation":"%s","destinationLocation":"%s",
                 "quantity":3,"unit":"piece","reason":"A3 transfer"}
                """.formatted(fixture.productId(), fixture.sourceCode(), fixture.destinationCode()), null)
                .andExpect(status().isCreated())
                );
        String outId = transfer.path("outMovementId").asText();
        String inId = transfer.path("inMovementId").asText();
        assertNotEquals(outId, inId);
        assertMovement(outId, fixture.productId(), "TRANSFER_OUT", -3.0);
        assertMovement(inId, fixture.productId(), "TRANSFER_IN", 3.0);
        assertBalance(fixture.productId(), fixture.sourceCode(), 7.0);
        assertBalance(fixture.productId(), fixture.destinationCode(), 3.0);

        JsonNode adjustment = json(postJson("/api/stock/adjustment", """
                {"productId":"%s","locationCode":"%s","quantityDelta":1,"unit":"piece",
                 "reason":"A3 adjustment","reference":"A3-%s"}
                """.formatted(fixture.productId(), fixture.destinationCode(), UUID.randomUUID()), null)
                .andExpect(status().isCreated()));
        assertMovement(adjustment.path("movementId").asText(), fixture.productId(), "ADJUSTMENT_IN", 1.0);
        assertBalance(fixture.productId(), fixture.destinationCode(), 4.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void configuredCartonEntryAndExitAreStoredInBasePieces() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        setHierarchy(fixture.productId(), "piece", "carton", "piece", 24);

        JsonNode entry = json(postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":2,"unit":"carton",
                 "reason":"S18.1 composite entry"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated()));

        assertEquals("piece", entry.path("unit").asText());
        assertEquals(48.0, entry.path("quantity").asDouble());
        assertMovement(entry.path("movementId").asText(), fixture.productId(), "ENTRY", 48.0);
        assertEquals("piece", jdbcTemplate.queryForObject(
                "SELECT base_unit FROM stock_balances WHERE product_id = ?",
                String.class, fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 48.0);
        int movementCountBeforeInvalidQuantity = countMovements(fixture.productId());

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":0.5,"unit":"carton",
                 "reason":"S18.1 invalid fractional carton"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().is4xxClientError());

        assertEquals(movementCountBeforeInvalidQuantity, countMovements(fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 48.0);

        JsonNode exit = json(postJson("/api/stock/exit", """
                {"productId":"%s","locationCode":"%s","quantity":1,"unit":"carton",
                 "reason":"S18.1 composite exit"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated()));

        assertEquals("piece", exit.path("unit").asText());
        assertEquals(24.0, exit.path("quantity").asDouble());
        assertMovement(exit.path("movementId").asText(), fixture.productId(), "EXIT", 24.0);
        assertBalance(fixture.productId(), fixture.sourceCode(), 24.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void rejectsUnknownUnitWithoutChangingExistingBalanceOrWritingMovement() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        setHierarchy(fixture.productId(), "piece", "carton", "piece", 24);
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":1,"unit":"carton",
                 "reason":"S18.1 canonical balance seed"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());
        assertBalance(fixture.productId(), fixture.sourceCode(), 24.0);
        int movementCount = countMovements(fixture.productId());

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":2,"unit":"crate",
                 "reason":"S18.1 unresolved-unit characterization"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().is4xxClientError());

        assertEquals(movementCount, countMovements(fixture.productId()));
        assertEquals("piece", jdbcTemplate.queryForObject(
                "SELECT base_unit FROM stock_balances WHERE product_id = ?",
                String.class, fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 24.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void rejectsConflictingUnitSourcesWithoutWritingBalanceOrMovement() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs(objectMapper.writeValueAsString(Map.of(
                "unitSystem", Map.of("baseUnit", "piece", "rules", List.of())
        )));
        product.setUnitSystem("carton");
        products.saveAndFlush(product);

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":2,"unit":"piece",
                 "reason":"S18.6 conflicting unit sources"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isConflict());

        assertEquals(0, countMovements(fixture.productId()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_balances WHERE product_id = ?",
                Integer.class, fixture.productId()));
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void unitHierarchyApiWritesCanonicalJsonAndCompatibilityColumnsTogether() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();

        mockMvc.perform(put("/api/produits/{id}/unit-hierarchy", fixture.productId())
                        .contentType("application/json")
                        .content("""
                                {"baseUnit":"piece","rules":[
                                  {"fromUnit":"carton","toUnit":"piece","factor":24}
                                ],"salePrices":{},"purchasePrices":{}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.baseUnit").value("piece"))
                .andExpect(jsonPath("$.rules[0].factorToBase").value(24));

        ProductJpa persisted = products.findById(fixture.productId()).orElseThrow();
        JsonNode attributes = objectMapper.readTree(persisted.getAttributs());
        assertEquals("piece", attributes.path("unitSystem").path("baseUnit").asText());
        assertEquals("piece", persisted.getBaseUnit());
        assertEquals("piece", persisted.getUnitSystem());
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void incompleteHistoricalHierarchyIsDiagnosedWithoutChangingProductOrStock() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs("{\"unitSystem\":{\"rules\":[]}}");
        products.saveAndFlush(product);

        mockMvc.perform(get("/api/produits/{id}/unit-hierarchy", fixture.productId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString(
                        "PRODUCT_UNIT_CONFIGURATION_INVALID")));

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":1,"unit":"piece",
                 "reason":"S18.7 incomplete historical hierarchy"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString(
                        "PRODUCT_UNIT_CONFIGURATION_INVALID")));

        ProductJpa unchanged = products.findById(fixture.productId()).orElseThrow();
        assertEquals("{\"unitSystem\":{\"rules\":[]}}", unchanged.getAttributs());
        assertEquals("piece", unchanged.getBaseUnit());
        assertEquals(0, countMovements(fixture.productId()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_balances WHERE product_id = ?",
                Integer.class, fixture.productId()));
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void fullApplicationRestartPreservesPreloadedHistoricalProductStockAndMovements() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":7,"unit":"piece",
                 "reason":"S18.8 restart snapshot"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());

        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs("{\"unitSystem\":{\"rules\":[]}}");
        products.saveAndFlush(product);
        ProductUnitJpa historicalUnit = new ProductUnitJpa();
        historicalUnit.setProduct(product);
        historicalUnit.setUnitName("piece");
        historicalUnit.setUnitType("STANDARD");
        historicalUnit.setSortOrder(0);
        historicalUnit.setMinQuantity(0.0);
        historicalUnit.setCreatedAt(LocalDateTime.now());
        historicalUnit.setUpdatedAt(LocalDateTime.now());
        productUnits.saveAndFlush(historicalUnit);
        List<Map<String, Object>> productsBefore = jdbcTemplate.queryForList(
                "SELECT attributs, base_unit, unit_system FROM products WHERE id = ?",
                fixture.productId());
        List<Map<String, Object>> productUnitsBefore = jdbcTemplate.queryForList("""
                SELECT id, unit_name, unit_type, sort_order, min_quantity, created_at, updated_at
                FROM product_units WHERE product_id = ? ORDER BY id
                """, fixture.productId());
        List<Map<String, Object>> balancesBefore = jdbcTemplate.queryForList("""
                SELECT base_unit, current_quantity, reserved_quantity
                FROM stock_balances WHERE product_id = ? ORDER BY location_id
                """, fixture.productId());
        List<Map<String, Object>> movementsBefore = jdbcTemplate.queryForList("""
                SELECT id, type, quantite, unite, unite_saisie, quantite_convertie
                FROM stock_movements WHERE product_id = ? ORDER BY timestamp, id
                """, fixture.productId());

        try (ConfigurableApplicationContext restarted = new SpringApplicationBuilder(MyStockyApplication.class)
                .resourceLoader(new DefaultResourceLoader(MyStockyApplication.class.getClassLoader()))
                .profiles("prod", "jpa")
                .web(WebApplicationType.NONE)
                .run(
                        "--application.bootstrap.mode=SAFE",
                        "--mystocky.seed.default-users=false",
                        "--spring.datasource.url=jdbc:sqlite:" + databasePath,
                        "--spring.datasource.driver-class-name=org.sqlite.JDBC",
                        "--spring.datasource.hikari.maximum-pool-size=2",
                        "--spring.datasource.hikari.connection-init-sql=PRAGMA busy_timeout=5000",
                        "--spring.jpa.hibernate.ddl-auto=none",
                        "--spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
                        "--spring.sql.init.mode=never",
                        "--JWT_SECRET=s18-8-restart-test-key"
                )) {
            assertTrue(restarted.isActive());
            JdbcTemplate restartedJdbc = new JdbcTemplate(restarted.getBean(javax.sql.DataSource.class));
            assertEquals(productsBefore, restartedJdbc.queryForList(
                    "SELECT attributs, base_unit, unit_system FROM products WHERE id = ?",
                    fixture.productId()));
            assertEquals(productUnitsBefore, restartedJdbc.queryForList("""
                    SELECT id, unit_name, unit_type, sort_order, min_quantity, created_at, updated_at
                    FROM product_units WHERE product_id = ? ORDER BY id
                    """, fixture.productId()));
            assertEquals(balancesBefore, restartedJdbc.queryForList("""
                    SELECT base_unit, current_quantity, reserved_quantity
                    FROM stock_balances WHERE product_id = ? ORDER BY location_id
                    """, fixture.productId()));
            assertEquals(movementsBefore, restartedJdbc.queryForList("""
                    SELECT id, type, quantite, unite, unite_saisie, quantite_convertie
                    FROM stock_movements WHERE product_id = ? ORDER BY timestamp, id
                    """, fixture.productId()));
        }
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void rejectsOperationWhenExistingBalanceDeclaresAnIncompatibleUnit() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":24,"unit":"piece",
                 "reason":"S18.2 legacy balance fixture"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());
        jdbcTemplate.update("UPDATE stock_balances SET base_unit = 'carton' WHERE product_id = ?",
                fixture.productId());
        int movementCount = countMovements(fixture.productId());

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":1,"unit":"piece",
                 "reason":"S18.2 mismatched balance"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().is4xxClientError());

        assertEquals(movementCount, countMovements(fixture.productId()));
        assertEquals("carton", jdbcTemplate.queryForObject(
                "SELECT base_unit FROM stock_balances WHERE product_id = ?",
                String.class, fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 24.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void baseUnitMigrationChangesProductUnitWithoutRewritingExistingBalanceOrMovements() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":48,"unit":"piece",
                 "reason":"S18.1 historical base-unit fixture"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());
        int movementCountBefore = countMovements(fixture.productId());

        setHierarchy(fixture.productId(), "carton", "carton", "piece", 24);
        BaseUnitMigrationService.MigrationResult migrationResult = baseUnitMigrationService.migrateBaseUnits();

        assertEquals(1, migrationResult.blockedByHistory());
        assertEquals("piece", products.findById(fixture.productId()).orElseThrow().getBaseUnit());
        assertEquals("piece", jdbcTemplate.queryForObject(
                "SELECT base_unit FROM stock_balances WHERE product_id = ?",
                String.class, fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 48.0);
        assertEquals(movementCountBefore, countMovements(fixture.productId()));
    }

    @Test
    void concurrentBalanceCreationSerializesBeforeBaseUnitChange() throws Exception {
        Fixture fixture = createFixture();
        CountDownLatch balanceCreated = new CountDownLatch(1);
        CountDownLatch allowBalanceCommit = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        Future<?> balanceCreation = executor.submit(() -> transaction.execute(status -> {
            products.lockProductRowForUpdate(fixture.productId());
            jdbcTemplate.update("""
                    INSERT INTO stock_balances
                    (product_id, location_id, base_unit, current_quantity, reserved_quantity, created_at, updated_at)
                    VALUES (?, (SELECT id FROM stock_locations WHERE code = ?), 'piece', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """, fixture.productId(), fixture.sourceCode());
            balanceCreated.countDown();
            await(allowBalanceCommit);
            return null;
        }));

        try {
            assertTrue(balanceCreated.await(5, TimeUnit.SECONDS));
            Future<?> baseChange = executor.submit(() -> configureProductUnitsUseCase.execute(
                    new ConfigureProductUnitsCommand(new ProductId(fixture.productId()), "kg",
                            List.of(), Map.of(), Map.of(), false, "concurrency-test")));
            assertFalse(baseChange.isDone(), "base-unit change must wait for the balance transaction");
            allowBalanceCommit.countDown();
            balanceCreation.get(5, TimeUnit.SECONDS);

            var failure = assertThrows(java.util.concurrent.ExecutionException.class,
                    () -> baseChange.get(5, TimeUnit.SECONDS));
            assertTrue(failure.getCause() instanceof IllegalStateException);
            assertEquals("piece", products.findById(fixture.productId()).orElseThrow().getBaseUnit());
            assertEquals(0, countMovements(fixture.productId()));
        } finally {
            allowBalanceCommit.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void baseUnitChangeRejectsBalanceWithReservedQuantityAndZeroCurrentQuantity() {
        Fixture fixture = createFixture();
        jdbcTemplate.update("""
                INSERT INTO stock_balances
                (product_id, location_id, base_unit, current_quantity, reserved_quantity, created_at, updated_at)
                VALUES (?, (SELECT id FROM stock_locations WHERE code = ?), 'piece', 0, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """, fixture.productId(), fixture.sourceCode());

        assertThrows(IllegalStateException.class, () -> configureProductUnitsUseCase.execute(
                new ConfigureProductUnitsCommand(new ProductId(fixture.productId()), "kg",
                        List.of(), Map.of(), Map.of(), false, "reserved-balance-test")));
        assertEquals("piece", products.findById(fixture.productId()).orElseThrow().getBaseUnit());
        assertEquals(0, countMovements(fixture.productId()));
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void entryReplayWithSameIdempotencyKeyDoesNotWriteTwice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        String request = """
                {"productId":"%s","locationCode":"%s","quantity":5,"unit":"piece","reason":"A3 replay"}
                """.formatted(fixture.productId(), fixture.sourceCode());

        JsonNode first = json(postJson("/api/stock/entry", request, "a3-entry-replay")
                .andExpect(status().isCreated()));
        JsonNode replay = json(postJson("/api/stock/entry", request, "a3-entry-replay")
                .andExpect(status().isCreated()));

        assertEquals(first.path("movementId").asText(), replay.path("movementId").asText());
        assertEquals("IDEMPOTENT-EXISTING", replay.path("intentLogId").asText());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND idempotency_key = ?",
                Integer.class, fixture.productId(), "a3-entry-replay"));
        assertBalance(fixture.productId(), fixture.sourceCode(), 5.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void balanceFailureAfterMovementInsertRollsBackBothWrites() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":5,"unit":"piece","reason":"seed"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());

        int movementCount = countMovements(fixture.productId());
        triggerName = "fail_stock_balance_" + UUID.randomUUID().toString().replace("-", "");
        String locationId = jdbcTemplate.queryForObject(
                "SELECT id FROM stock_locations WHERE code = ?", String.class, fixture.sourceCode());
        jdbcTemplate.execute("CREATE TRIGGER " + triggerName
                + " BEFORE UPDATE ON stock_balances WHEN OLD.product_id = '" + fixture.productId()
                + "' AND OLD.location_id = '" + locationId
                + "' BEGIN SELECT RAISE(ABORT, 'A3 forced balance failure'); END");

        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":2,"unit":"piece",
                 "reason":"must rollback","sourceReference":"A3-rollback-%s"}
                """.formatted(fixture.productId(), fixture.sourceCode(), UUID.randomUUID()), null)
                .andExpect(status().is5xxServerError());

        assertEquals(movementCount, countMovements(fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 5.0);
    }

    @Test
    @WithMockUser(username = "stock-a3-admin", roles = "ADMIN")
    void incomingTransferFailureRollsBackOutgoingMovementAndBalances() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("stock-a3-admin");
        Fixture fixture = createFixture();
        postJson("/api/stock/entry", """
                {"productId":"%s","locationCode":"%s","quantity":5,"unit":"piece","reason":"seed"}
                """.formatted(fixture.productId(), fixture.sourceCode()), null)
                .andExpect(status().isCreated());

        int movementCount = countMovements(fixture.productId());
        triggerName = "fail_stock_transfer_in_" + UUID.randomUUID().toString().replace("-", "");
        jdbcTemplate.execute("CREATE TRIGGER " + triggerName
                + " BEFORE INSERT ON stock_movements WHEN NEW.product_id = '" + fixture.productId()
                + "' AND NEW.type = 'TRANSFER_IN'"
                + " BEGIN SELECT RAISE(ABORT, 'A3 forced incoming transfer failure'); END");

        postJson("/api/stock/transfer", """
                {"productId":"%s","sourceLocation":"%s","destinationLocation":"%s",
                 "quantity":2,"unit":"piece","reason":"must rollback"}
                """.formatted(fixture.productId(), fixture.sourceCode(), fixture.destinationCode()), null)
                .andExpect(status().is5xxServerError());

        assertEquals(movementCount, countMovements(fixture.productId()));
        assertBalance(fixture.productId(), fixture.sourceCode(), 5.0);
        assertEquals(0, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM stock_balances b
                JOIN stock_locations l ON l.id = b.location_id
                WHERE b.product_id = ? AND l.code = ?
                """, Integer.class, fixture.productId(), fixture.destinationCode()));
    }

    private org.springframework.test.web.servlet.ResultActions postJson(String path, String body, String key)
            throws Exception {
        var request = post(path).contentType("application/json").content(body);
        if (key != null) request.header("Idempotency-Key", key);
        return mockMvc.perform(request);
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    private Fixture createFixture() {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String productId = "A3P" + suffix;
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() -> locations.saveAndFlush(
                locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new java.util.ArrayList<>());
        StockLocationJpa source = locations.saveAndFlush(
                locationFactory.createChild(root, "A3Source" + suffix, LocationKind.STORAGE_AREA));
        StockLocationJpa destination = locations.saveAndFlush(
                locationFactory.createChild(root, "A3Destination" + suffix, LocationKind.STORAGE_AREA));

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Stock command integration " + suffix);
        product.setBaseUnit("piece");
        product.setPrixAchat(BigDecimal.ONE);
        product.setPrixVente(BigDecimal.TEN);
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);
        return new Fixture(productId, source.getCode(), destination.getCode());
    }

    private void setHierarchy(String productId, String baseUnit, String parentUnit, String childUnit, int factor)
            throws Exception {
        ProductJpa product = products.findById(productId).orElseThrow();
        product.setAttributs(objectMapper.writeValueAsString(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", baseUnit,
                        "rules", List.of(Map.of(
                                "fromUnit", parentUnit,
                                "toUnit", childUnit,
                                "factor", factor
                        ))
                )
        )));
        products.saveAndFlush(product);
    }

    private void assertMovement(String id, String productId, String type, double quantity) {
        assertEquals(productId, jdbcTemplate.queryForObject(
                "SELECT product_id FROM stock_movements WHERE id = ?", String.class, id));
        assertEquals(type, jdbcTemplate.queryForObject(
                "SELECT type FROM stock_movements WHERE id = ?", String.class, id));
        assertEquals(quantity, jdbcTemplate.queryForObject(
                "SELECT quantite FROM stock_movements WHERE id = ?", Double.class, id));
    }

    private void assertBalance(String productId, String locationCode, double expected) {
        Double quantity = jdbcTemplate.queryForObject("""
                SELECT b.current_quantity FROM stock_balances b
                JOIN stock_locations l ON l.id = b.location_id
                WHERE b.product_id = ? AND l.code = ?
                """, Double.class, productId, locationCode);
        assertEquals(expected, quantity);
    }

    private int countMovements(String productId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, productId);
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting for concurrent transaction release");
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Concurrent transaction interrupted", exception);
        }
    }

    private record Fixture(String productId, String sourceCode, String destinationCode) {}
}
