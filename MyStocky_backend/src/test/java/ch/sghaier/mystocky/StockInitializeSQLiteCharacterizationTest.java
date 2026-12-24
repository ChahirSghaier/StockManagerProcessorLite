package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.services.SetupStateService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.Ordered;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Exercises the A3.1 initialization contract through the real SQLite/JPA HTTP path. */
@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "JWT_SECRET=s19-stock-initialize-characterization"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestExecutionListeners(listeners = StockInitializeSQLiteCharacterizationTest.TemporaryDatabaseCleanupListener.class,
        mergeMode = TestExecutionListeners.MergeMode.MERGE_WITH_DEFAULTS)
class StockInitializeSQLiteCharacterizationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-stock-initialize-" + UUID.randomUUID() + ".db")
                .toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private LocationFactory locationFactory;
    @MockBean private SetupStateService setupStateService;

    @BeforeEach
    void markSetupCompleteForTheRealSecurityFilters() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
    }

    public static class TemporaryDatabaseCleanupListener implements TestExecutionListener, Ordered {
        @Override
        public int getOrder() {
            return 1000;
        }

        @Override
        public void afterTestClass(TestContext context) {
            if (databasePath == null) return;
            try {
                Files.deleteIfExists(databasePath);
                Files.deleteIfExists(Path.of(databasePath + "-journal"));
                Files.deleteIfExists(Path.of(databasePath + "-wal"));
                Files.deleteIfExists(Path.of(databasePath + "-shm"));
            } catch (IOException e) {
                throw new IllegalStateException("Could not delete temporary initialize SQLite database", e);
            }
        }
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void freshInitializePersistsMovementBalanceAndRealMovementId() throws Exception {
        Fixture fixture = createFixture();

        MvcResult result = postInitialize(fixture, 10.0, null)
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());

        assertTrue(response.path("success").asBoolean());
        assertEquals(fixture.productId(), response.path("productId").asText());
        assertEquals(fixture.locationCode(), response.path("locationCode").asText());
        assertEquals(10.0, response.path("quantity").asDouble());
        assertEquals(10.0, response.path("balance").path("newBalance").asDouble());

        String reportedMovementId = response.path("movementId").asText();
        assertNotNull(reportedMovementId);
        assertEquals(1, movementCount(fixture.productId()));
        assertEquals(1, balanceCount(fixture.productId(), fixture.locationCode()));
        assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM stock_movements
                WHERE id = ? AND type = 'INITIALIZATION' AND to_location_id =
                    (SELECT id FROM stock_locations WHERE code = ?)
                """, Integer.class, reportedMovementId, fixture.locationCode()));
        assertEquals(10.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
        assertTrue(response.path("intentLogId").isNull());
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void initializeConvertsConfiguredCartonsIntoBasePieces() throws Exception {
        Fixture fixture = createFixture();
        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs(objectMapper.writeValueAsString(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24
                        ))
                )
        )));
        products.saveAndFlush(product);

        MvcResult result = postInitialize(fixture, 2.0, "carton", null)
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());

        assertEquals("carton", response.path("unit").asText());
        assertEquals(2.0, response.path("quantity").asDouble());
        assertEquals(48.0, response.path("balance").path("newBalance").asDouble());
        assertEquals(48.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
        assertEquals("piece", jdbcTemplate.queryForObject(
                "SELECT base_unit FROM stock_balances WHERE product_id = ?",
                String.class, fixture.productId()));
        assertEquals(1, movementCount(fixture.productId()));
        assertEquals(48.0, jdbcTemplate.queryForObject(
                "SELECT quantite FROM stock_movements WHERE product_id = ?",
                Double.class, fixture.productId()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void failedFractionalCartonInitializationDoesNotPersistMovementOrBalance() throws Exception {
        Fixture fixture = createFixture();
        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs(objectMapper.writeValueAsString(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24
                        ))
                )
        )));
        products.saveAndFlush(product);

        postInitialize(fixture, 0.5, "carton", null).andExpect(status().is4xxClientError());

        assertEquals(0, movementCount(fixture.productId()));
        assertEquals(0, balanceCount(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void failedUnknownUnitInitializationDoesNotPersistMovementOrBalance() throws Exception {
        Fixture fixture = createFixture();
        ProductJpa product = products.findById(fixture.productId()).orElseThrow();
        product.setAttributs(objectMapper.writeValueAsString(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24
                        ))
                )
        )));
        products.saveAndFlush(product);

        postInitialize(fixture, 2.0, "crate", null).andExpect(status().is4xxClientError());

        assertEquals(0, movementCount(fixture.productId()));
        assertEquals(0, balanceCount(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void existingPositiveBalanceIsRejectedWithoutMutation() throws Exception {
        Fixture fixture = createFixture();
        mockMvc.perform(post("/api/stock/entry")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"%s","locationCode":"%s","quantity":5,
                                 "unit":"piece","reason":"A3.1 existing-balance fixture"}
                                """.formatted(fixture.productId(), fixture.locationCode())))
                .andExpect(status().isCreated());

        int movementCountBefore = movementCount(fixture.productId());
        assertEquals(1, movementCountBefore);
        assertEquals(5.0, balanceQuantity(fixture.productId(), fixture.locationCode()));

        postInitialize(fixture, 10.0, null).andExpect(status().isConflict());
        assertEquals(movementCountBefore, movementCount(fixture.productId()));
        assertEquals(5.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void existingZeroBalanceRowIsRejectedWithoutMutation() throws Exception {
        Fixture fixture = createFixture();
        mockMvc.perform(post("/api/stock/entry")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"%s","locationCode":"%s","quantity":5,
                                 "unit":"piece","reason":"A3.1 zero-balance fixture"}
                                """.formatted(fixture.productId(), fixture.locationCode())))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/stock/exit")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"%s","locationCode":"%s","quantity":5,
                                 "unit":"piece","reason":"A3.1 zero-balance fixture"}
                                """.formatted(fixture.productId(), fixture.locationCode())))
                .andExpect(status().isCreated());

        int movementCountBefore = movementCount(fixture.productId());
        assertEquals(0.0, balanceQuantity(fixture.productId(), fixture.locationCode()));

        postInitialize(fixture, 10.0, null).andExpect(status().isConflict());
        assertEquals(movementCountBefore, movementCount(fixture.productId()));
        assertEquals(0.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void sameKeyAndSameContentReplaysExactPersistedResultWithoutAnotherWrite() throws Exception {
        Fixture fixture = createFixture();

        JsonNode first = response(postInitialize(fixture, 10.0, "a31-same-key")
                .andExpect(status().isCreated()).andReturn());
        JsonNode replay = response(postInitialize(fixture, 10.0, "a31-same-key")
                .andExpect(status().isCreated()).andReturn());

        assertEquals(first, replay);
        assertEquals(1, movementCount(fixture.productId()));
        assertEquals(1, balanceCount(fixture.productId(), fixture.locationCode()));
        assertEquals(1, operationCount("a31-same-key"));
        assertEquals(10.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void sameKeyWithChangedContentConflictsWithoutMutation() throws Exception {
        Fixture fixture = createFixture();

        postInitialize(fixture, 10.0, "a31-changed-key").andExpect(status().isCreated());
        postInitialize(fixture, 11.0, "a31-changed-key").andExpect(status().isConflict());

        assertEquals(1, movementCount(fixture.productId()));
        assertEquals(1, balanceCount(fixture.productId(), fixture.locationCode()));
        assertEquals(1, operationCount("a31-changed-key"));
        assertEquals(10.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void requestWithoutKeyIsASeparateAttemptButExistingBalanceStillBlocksIt() throws Exception {
        Fixture fixture = createFixture();
        int operationCountBefore = operationCount();

        response(postInitialize(fixture, 10.0, null).andExpect(status().isCreated()).andReturn());
        postInitialize(fixture, 10.0, null).andExpect(status().isConflict());

        assertEquals(1, movementCount(fixture.productId()));
        assertEquals(1, balanceCount(fixture.productId(), fixture.locationCode()));
        assertEquals(operationCountBefore, operationCount());
        assertEquals(10.0, balanceQuantity(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s194-init-admin", roles = "ADMIN")
    void failureSavingReplaySnapshotRollsBackMovementAndBalance() throws Exception {
        Fixture fixture = createFixture();
        jdbcTemplate.execute("""
                CREATE TRIGGER fail_stock_initialization_snapshot
                BEFORE INSERT ON stock_initialization_operations
                WHEN EXISTS (SELECT 1 FROM stock_movements WHERE id = NEW.movement_id)
                 AND EXISTS (
                    SELECT 1
                    FROM stock_movements m
                    JOIN stock_balances b
                      ON b.product_id = m.product_id AND b.location_id = m.to_location_id
                    WHERE m.id = NEW.movement_id
                 )
                BEGIN SELECT RAISE(ABORT, 'forced snapshot failure'); END
                """);
        try {
            postInitialize(fixture, 10.0, "a31-rollback")
                    .andExpect(status().is5xxServerError());

            assertEquals(0, movementCount(fixture.productId()));
            assertEquals(0, balanceCount(fixture.productId(), fixture.locationCode()));
            assertEquals(0, operationCount("a31-rollback"));
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS fail_stock_initialization_snapshot");
        }
    }

    @Test
    void anonymousRequestIsRejectedByActiveSecurityFilters() throws Exception {
        mockMvc.perform(post("/api/stock/initialize")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "s194-init-agent", roles = "AGENT")
    void agentIsDeniedWithForbiddenInsteadOfServerError() throws Exception {
        mockMvc.perform(post("/api/stock/initialize")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productId":"not-reached","locationCode":"not-reached",
                                 "quantity":1,"unit":"piece"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "s194-init-manager", roles = "MANAGER")
    void managerRequestIsRejectedByTheActiveUrlMatcher() throws Exception {
        mockMvc.perform(post("/api/stock/initialize")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    private org.springframework.test.web.servlet.ResultActions postInitialize(
            Fixture fixture, double quantity, String idempotencyKey) throws Exception {
        return postInitialize(fixture, quantity, "piece", idempotencyKey);
    }

    private org.springframework.test.web.servlet.ResultActions postInitialize(
            Fixture fixture, double quantity, String unit, String idempotencyKey) throws Exception {
        var request = post("/api/stock/initialize")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"productId":"%s","locationCode":"%s","quantity":%s,
                         "unit":"%s","reason":"A3.1 characterization"}
                        """.formatted(fixture.productId(), fixture.locationCode(), quantity, unit));
        if (idempotencyKey != null) request.header("Idempotency-Key", idempotencyKey);
        return mockMvc.perform(request);
    }

    private JsonNode response(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private Fixture createFixture() {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String productId = "A31P" + suffix;

        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() -> locations.saveAndFlush(
                locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa storageArea = locations.saveAndFlush(locationFactory.createChild(
                root, "A31" + suffix, LocationKind.STORAGE_AREA));

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Stock initialize characterization " + suffix);
        product.setBaseUnit("piece");
        product.setPrixAchat(BigDecimal.ONE);
        product.setPrixVente(BigDecimal.TEN);
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);
        return new Fixture(productId, storageArea.getCode());
    }

    private int movementCount(String productId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, productId);
    }

    private int balanceCount(String productId, String locationCode) {
        return jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM stock_balances b
                JOIN stock_locations l ON l.id = b.location_id
                WHERE b.product_id = ? AND l.code = ?
                """, Integer.class, productId, locationCode);
    }

    private double balanceQuantity(String productId, String locationCode) {
        return jdbcTemplate.queryForObject("""
                SELECT b.current_quantity FROM stock_balances b
                JOIN stock_locations l ON l.id = b.location_id
                WHERE b.product_id = ? AND l.code = ?
                """, Double.class, productId, locationCode);
    }

    private int operationCount(String requestKey) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_initialization_operations WHERE request_key = ?",
                Integer.class, requestKey);
    }

    private int operationCount() {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_initialization_operations", Integer.class);
    }

    private record Fixture(String productId, String locationCode) {}
}
