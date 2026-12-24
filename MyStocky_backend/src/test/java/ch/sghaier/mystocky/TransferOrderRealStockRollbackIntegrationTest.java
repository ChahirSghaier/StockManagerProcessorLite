package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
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
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.transfer.api.MovementWritePort;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.internal.TransferOrderRepository;
import ch.sghaier.mystocky.transfer.internal.jpa.JpaTransferOrderRepositoryAdapter;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.aop.support.AopUtils;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.junit.jupiter.api.TestInstance;

import javax.sql.DataSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "JWT_SECRET=s19-transfer-rollback-test-key"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class TransferOrderRealStockRollbackIntegrationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-transfer-rollback-" + UUID.randomUUID() + ".db").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
    }

    @AfterAll
    void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        try {
            if (dataSource instanceof HikariDataSource hikariDataSource) {
                hikariDataSource.close();
            }
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException ignored) {
            // The isolated SQLite pool may release its files at context teardown.
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private DataSource dataSource;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private LocationFactory locationFactory;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private JpaStockBalanceRepository balances;
    @Autowired private JpaStockMovementRepository movements;
    @Autowired private ch.sghaier.mystocky.transfer.internal.TransferService transferService;
    @Autowired private StockWriteService stockWriter;
    @Autowired private TransferOrderRepository transferOrders;
    @Autowired private MovementWritePort movementWritePort;
    @MockBean private CurrentUserProvider currentUserProvider;

    @Test
    @WithMockUser(username = "s19-transfer-test", roles = "ADMIN")
    void trackedTransferCommitsDistinctOutAndInMovementsAndBothBalances() throws Exception {
        assertTrue(AopUtils.isAopProxy(transferService));
        assertInstanceOf(JpaTransferOrderRepositoryAdapter.class, transferOrders);
        assertTrue(movementWritePort.getClass().getName().contains("InventoryMovementWritePortAdapter"));
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-transfer-test");

        Fixture fixture = createFixture();
        String destinationCode = createStorageLocation("TR-DST");
        String createResponse = mockMvc.perform(post("/api/admin/transfers")
                        .contentType("application/json")
                        .content("{\"sourceLocation\":\"" + fixture.sourceLocation() + "\","
                                + "\"destinationLocation\":\"" + destinationCode + "\","
                                + "\"createdBy\":\"s19-transfer-test\",\"lines\":[{"
                                + "\"productId\":\"" + fixture.productId() + "\","
                                + "\"unit\":\"piece\",\"quantity\":2}]}"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andReturn().getResponse().getContentAsString();
        String transferId = objectMapper.readTree(createResponse).path("transferId").asText();

        JsonNode response = objectMapper.readTree(mockMvc.perform(
                        post("/api/admin/transfers/{id}/execute", transferId))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.success").value(true))
                .andReturn().getResponse().getContentAsString());
        String outMovementId = response.path("outMovementId").asText();
        String inMovementId = response.path("inMovementId").asText();
        assertFalse(outMovementId.isBlank());
        assertFalse(inMovementId.isBlank());
        assertFalse(outMovementId.equals(inMovementId));

        var out = movements.findById(outMovementId).orElseThrow();
        var in = movements.findById(inMovementId).orElseThrow();
        assertEquals(fixture.productId(), out.getProductId());
        assertEquals(fixture.productId(), in.getProductId());
        assertEquals("piece", out.getUnite());
        assertEquals("piece", in.getUnite());
        assertEquals("OUT", out.getType());
        assertEquals("IN", in.getType());
        assertEquals(fixture.sourceLocation(), jdbcTemplate.queryForObject(
                "select l.code from stock_movements m join stock_locations l on l.id = m.from_location_id where m.id = ?",
                String.class, outMovementId));
        assertEquals(destinationCode, jdbcTemplate.queryForObject(
                "select l.code from stock_movements m join stock_locations l on l.id = m.to_location_id where m.id = ?",
                String.class, inMovementId));
        assertEquals(2.0, out.getQuantite());
        assertEquals(2.0, in.getQuantite());

        assertEquals(3.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.sourceLocation(), "piece").orElseThrow().getCurrentQuantity());
        assertEquals(2.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), destinationCode, "piece").orElseThrow().getCurrentQuantity());
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where id = ? and product_id = ?",
                Integer.class, outMovementId, fixture.productId()));
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where id = ? and product_id = ?",
                Integer.class, inMovementId, fixture.productId()));
        assertEquals(2, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where reference_id = ?",
                Integer.class, transferId));
        assertEquals("COMPLETED", transferService.getTransfer(
                ch.sghaier.mystocky.transfer.domain.TransferOrderId.fromString(transferId)).status().name());
    }

    @Test
    @WithMockUser(username = "s19-transfer-test", roles = "ADMIN")
    void failedDestinationMovementRollsBackSourceMovementAndTransferState() throws Exception {
        assertTrue(AopUtils.isAopProxy(transferService));
        assertInstanceOf(JpaTransferOrderRepositoryAdapter.class, transferOrders);
        assertTrue(movementWritePort.getClass().getName().contains("InventoryMovementWritePortAdapter"));
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-transfer-test");

        Fixture fixture = createFixture();
        String transferResponse = mockMvc.perform(post("/api/admin/transfers")
                        .contentType("application/json")
                        .content("{\"sourceLocation\":\"" + fixture.sourceLocation() + "\","
                                + "\"destinationLocation\":\"MISSING-" + fixture.productId() + "\","
                                + "\"createdBy\":\"s19-transfer-test\",\"lines\":[{"
                                + "\"productId\":\"" + fixture.productId() + "\","
                                + "\"unit\":\"piece\",\"quantity\":2}]}"))
                .andReturn().getResponse().getContentAsString();
        String transferId = objectMapper.readTree(transferResponse).path("transferId").asText();
        assertFalse(transferId.isBlank());

        mockMvc.perform(post("/api/admin/transfers/{id}/execute", transferId))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.success").value(false));

        TransferOrder persisted = transferOrders.findById(TransferOrderId.fromString(transferId));
        assertEquals("DRAFT", persisted.status().name());
        assertEquals(5.0, balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.sourceLocation(), "piece").orElseThrow().getCurrentQuantity());
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ? and reference_id = ?",
                Integer.class, fixture.productId(), transferId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from stock_balances b join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ?",
                Integer.class, fixture.productId(), "MISSING-" + fixture.productId()));
        assertEquals(0, movements.findByProduct_Id(fixture.productId()).stream()
                .filter(movement -> transferId.equals(movement.getReferenceId())).count());
    }

    private Fixture createFixture() {
        String productId = "TRANSFER-" + UUID.randomUUID().toString().substring(0, 8);
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa source = locationFactory.createChild(
                root, "TR-SRC-" + UUID.randomUUID().toString().substring(0, 8), LocationKind.STORAGE_AREA);
        locations.saveAndFlush(source);

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Transfer rollback integration");
        product.setBaseUnit("piece");
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);

        assertTrue(stockWriter.writeStockChange(StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(productId)
                .sku(productId)
                .unite("piece")
                .localisationDestination(source.getCode())
                .quantite(new BigDecimal("5"))
                .type(MovementType.IN)
                .origin("TEST")
                .originType(OriginType.INVENTORY)
                .originId("SEED-" + productId)
                .idempotencyKey("SEED-" + productId)
                .timestamp(LocalDateTime.now())
                .build()));
        return new Fixture(productId, source.getCode());
    }

    private String createStorageLocation(String prefix) {
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa location = locationFactory.createChild(
                root, prefix + "-" + UUID.randomUUID().toString().substring(0, 8), LocationKind.STORAGE_AREA);
        locations.saveAndFlush(location);
        return location.getCode();
    }

    private record Fixture(String productId, String sourceLocation) {}
}
