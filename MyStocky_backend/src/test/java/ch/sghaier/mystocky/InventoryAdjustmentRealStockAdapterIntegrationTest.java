package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentProductPort;
import ch.sghaier.mystocky.inventory.api.dto.CreateReservationRequest;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.internal.jpa.JpaInventoryAdjustmentAdapter;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.StockWriteService;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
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
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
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
        "JWT_SECRET=s19-inventory-adjustment-test-key"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class InventoryAdjustmentRealStockAdapterIntegrationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-inventory-adjustment-" + UUID.randomUUID() + ".db").toAbsolutePath();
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
    @Autowired private StockWriteService stockWriter;
    @Autowired private InventoryAdjustmentProductPort productPort;
    @Autowired private ReservationRepository reservationRepository;
    @MockBean private CurrentUserProvider currentUserProvider;

    @BeforeEach
    void verifyTheProductionAdapterIsSelected() {
        assertInstanceOf(JpaInventoryAdjustmentAdapter.class, productPort);
        when(currentUserProvider.getCurrentUserId()).thenReturn("inventory-adjustment-test");
    }

    @Test
    void adjustmentRouteWritesRealMovementAndBalance() throws Exception {
        Fixture fixture = createFixture("SUCCESS", "10");
        String body = request(fixture, "6", "inventory-adjustment-success");

        String response = mockMvc.perform(post("/api/admin/stock/inventory/adjust")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.locationId").value(fixture.locationCode()))
                .andExpect(jsonPath("$.lines[0].difference").value(-4))
                .andReturn().getResponse().getContentAsString();

        JsonNode result = objectMapper.readTree(response);
        String adjustmentId = result.path("adjustmentId").asText();
        StockMovementJpa movement = movements.findByProduct_Id(fixture.productId()).stream()
                .filter(m -> adjustmentId.equals(m.getOriginId()))
                .findFirst().orElseThrow();
        assertEquals("ADJUSTMENT_OUT", movement.getType());
        assertEquals("INVENTORY", movement.getOriginType());
        assertEquals("piece", movement.getUnite());
        assertEquals(4.0, movement.getQuantite());

        var balance = balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.locationCode(), "piece").orElseThrow();
        assertEquals(6.0, balance.getCurrentQuantity());
        assertEquals(6.0, jdbcTemplate.queryForObject(
                "select current_quantity from stock_balances b join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ? and b.base_unit = ?",
                Double.class, fixture.productId(), fixture.locationCode(), "piece"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ? and origin_id = ?",
                Integer.class, fixture.productId(), adjustmentId));
    }

    @Test
    void stockMovementAndBalanceRollbackWhenLaterLineFails() throws Exception {
        Fixture fixture = createFixture("ROLLBACK", "10");
        int movementCountBefore = movements.findByProduct_Id(fixture.productId()).size();
        String body = "{\"locationId\":\"" + fixture.locationCode() + "\","
                + "\"idempotencyKey\":\"inventory-adjustment-rollback\",\"items\":["
                + "{\"productId\":\"" + fixture.productId() + "\",\"countedQuantity\":6},"
                + "{\"productId\":\"missing-product\",\"countedQuantity\":2}]}";

        int responseStatus = mockMvc.perform(post("/api/admin/stock/inventory/adjust")
                        .contentType("application/json")
                        .content(body))
                .andReturn().getResponse().getStatus();

        assertTrue(responseStatus >= 400);
        assertEquals(movementCountBefore, movements.findByProduct_Id(fixture.productId()).size());
        assertEquals(10.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.locationCode(), "piece").orElseThrow().getCurrentQuantity());
        assertEquals(10.0, jdbcTemplate.queryForObject(
                "select current_quantity from stock_balances b join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ? and b.base_unit = ?",
                Double.class, fixture.productId(), fixture.locationCode(), "piece"));
        assertEquals(movementCountBefore, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ?",
                Integer.class, fixture.productId()));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void reservationHttpMutationsPersistDistinctOperationsThroughJpa() throws Exception {
        Fixture fixture = createFixture("RESERVATION", "10");
        CreateReservationRequest firstRequest = new CreateReservationRequest(
                fixture.productId(), "piece", fixture.locationCode(), 2.0,
                3600L, "ORDER", "order-reservation-1");
        CreateReservationRequest secondRequest = new CreateReservationRequest(
                fixture.productId(), "piece", fixture.locationCode(), 3.0,
                3600L, "ORDER", "order-reservation-2");

        JsonNode firstCreated = objectMapper.readTree(mockMvc.perform(post("/api/admin/inventory/reservations")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(firstRequest)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        JsonNode secondCreated = objectMapper.readTree(mockMvc.perform(post("/api/admin/inventory/reservations")
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(secondRequest)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());

        String firstId = firstCreated.path("id").asText();
        String secondId = secondCreated.path("id").asText();
        assertTrue(!firstId.equals(secondId));
        assertEquals(ReservationStatus.ACTIVE,
                reservationRepository.findById(ReservationId.fromString(firstId)).status());
        assertEquals(ReservationStatus.ACTIVE,
                reservationRepository.findById(ReservationId.fromString(secondId)).status());
        assertEquals(2, jdbcTemplate.queryForObject(
                "select count(*) from inventory_reservations where product_id = ?",
                Integer.class, fixture.productId()));

        mockMvc.perform(post("/api/admin/inventory/reservations/{id}/cancel", firstId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        mockMvc.perform(post("/api/admin/inventory/reservations/{id}/consume", secondId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONSUMED"));

        assertEquals(ReservationStatus.CANCELLED,
                reservationRepository.findById(ReservationId.fromString(firstId)).status());
        assertEquals(ReservationStatus.CONSUMED,
                reservationRepository.findById(ReservationId.fromString(secondId)).status());
        assertEquals(10.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.locationCode(), "piece").orElseThrow().getCurrentQuantity());
    }

    private Fixture createFixture(String suffix, String startingQuantity) {
        String productId = "INV-" + suffix + "-" + UUID.randomUUID().toString().substring(0, 8);
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa storage = locationFactory.createChild(
                root, "INV-" + UUID.randomUUID().toString().substring(0, 8), LocationKind.STORAGE_AREA);
        locations.saveAndFlush(storage);

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Inventory adjustment " + suffix);
        product.setBaseUnit("piece");
        product.setPrixAchat(BigDecimal.ONE);
        product.setPrixVente(BigDecimal.TEN);
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);

        boolean seeded = stockWriter.writeStockChange(StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(productId)
                .sku(productId)
                .unite("piece")
                .localisationDestination(storage.getCode())
                .quantite(new BigDecimal(startingQuantity))
                .type(MovementType.IN)
                .origin("TEST")
                .originType(OriginType.INVENTORY)
                .originId("SEED-" + productId)
                .idempotencyKey("SEED-" + productId)
                .timestamp(LocalDateTime.now())
                .build());
        assertTrue(seeded);
        return new Fixture(productId, storage.getCode());
    }

    private static String request(Fixture fixture, String count, String key) {
        return "{\"locationId\":\"" + fixture.locationCode() + "\","
                + "\"idempotencyKey\":\"" + key + "\",\"items\":["
                + "{\"productId\":\"" + fixture.productId() + "\",\"countedQuantity\":" + count + "}]}";
    }

    private record Fixture(String productId, String locationCode) {}
}
