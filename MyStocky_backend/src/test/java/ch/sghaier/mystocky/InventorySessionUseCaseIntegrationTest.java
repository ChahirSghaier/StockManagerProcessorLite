package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySessionRepository;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.StockWriteService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
        "JWT_SECRET=s19-inventory-session-test-key"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class InventorySessionUseCaseIntegrationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-inventory-session-" + UUID.randomUUID() + ".db").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
    }

    @AfterAll
    static void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        try {
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException ignored) {
            // SQLite may release the temporary file after the Spring context is closed.
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private LocationFactory locationFactory;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private JpaStockBalanceRepository balances;
    @Autowired private JpaStockMovementRepository movements;
    @Autowired private InventorySessionRepository sessions;
    @Autowired private StockWriteService stockWriter;
    @MockBean private CurrentUserProvider currentUserProvider;

    @Test
    void createCountSubmitApproveRoundTripsThroughJpaWithoutChangingStock() throws Exception {
        Fixture fixture = createFixture();
        int movementCountBefore = movements.findByProduct_Id(fixture.productId()).size();
        when(currentUserProvider.getCurrentUserId()).thenReturn("inventory-session-test");

        String created = mockMvc.perform(post("/api/admin/inventory/sessions")
                        .contentType("application/json")
                        .content("{\"scope\":\"LOCATION\",\"scopeLocationCode\":\""
                                + fixture.locationCode() + "\",\"notes\":\"phase7\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.lines[0].productId").value(fixture.productId()))
                .andExpect(jsonPath("$.lines[0].unit").value("piece"))
                .andReturn().getResponse().getContentAsString();
        JsonNode createdJson = objectMapper.readTree(created);
        String sessionId = createdJson.path("id").asText();

        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/open", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/record-count", sessionId)
                        .contentType("application/json")
                        .content("{\"productId\":\"" + fixture.productId()
                                + "\",\"unit\":\"piece\",\"countedQuantity\":7}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lines[0].countedQuantity").value(7))
                .andExpect(jsonPath("$.lines[0].difference").value(-3));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/submit", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVIEW"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/approve", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        var persisted = sessions.findById(InventorySessionId.fromString(sessionId)).orElseThrow();
        assertEquals("APPROVED", persisted.getStatus().name());
        assertEquals(0, new BigDecimal("7").compareTo(persisted.getLines().get(0).getCountedQuantity()));
        assertEquals(movementCountBefore, movements.findByProduct_Id(fixture.productId()).size());
        assertEquals(10.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.locationCode(), "piece").orElseThrow().getCurrentQuantity());
        assertEquals(movementCountBefore, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ?",
                Integer.class, fixture.productId()));
    }

    private Fixture createFixture() {
        String productId = "SESSION-" + UUID.randomUUID().toString().substring(0, 8);
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa storage = locationFactory.createChild(
                root, "SESSION-" + UUID.randomUUID().toString().substring(0, 8), LocationKind.STORAGE_AREA);
        locations.saveAndFlush(storage);

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Inventory session fixture");
        product.setBaseUnit("piece");
        product.setPrixAchat(BigDecimal.ONE);
        product.setPrixVente(BigDecimal.TEN);
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);

        assertTrue(stockWriter.writeStockChange(StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(productId)
                .sku(productId)
                .unite("piece")
                .localisationDestination(storage.getCode())
                .quantite(BigDecimal.TEN)
                .type(MovementType.IN)
                .origin("TEST")
                .originType(OriginType.INVENTORY)
                .originId("SEED-" + productId)
                .idempotencyKey("SEED-" + productId)
                .timestamp(LocalDateTime.now())
                .build()));
        return new Fixture(productId, storage.getCode());
    }

    private record Fixture(String productId, String locationCode) {}
}
