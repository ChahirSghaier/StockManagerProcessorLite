package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.inventory.acl.InventoryStockWritePortAdapter;
import ch.sghaier.mystocky.inventory.internal.StockMutationTraceGraph;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import ch.sghaier.mystocky.inventory.internal.WritePathCategory;
import ch.sghaier.mystocky.procurement.api.PurchaseOrderRepositoryPort;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.ArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
        "JWT_SECRET=s19-receiving-real-stock-test-key"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ReceivingRealStockAdapterIntegrationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-receiving-real-stock-" + UUID.randomUUID() + ".db").toAbsolutePath();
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
            // Spring closes the SQLite pool at class teardown; cleanup is best-effort on Windows.
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private LocationFactory locationFactory;
    @Autowired private JpaIntentLogRepository intentLogs;
    @Autowired private JpaProductRepository products;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private JpaStockBalanceRepository balances;
    @Autowired private JpaStockMovementRepository movements;
    @Autowired private PurchaseOrderRepositoryPort purchaseOrders;
    @Autowired private StockWritePort stockWritePort;
    @Autowired private StockMutationTraceGraph mutationTraceGraph;
    @MockBean private CurrentUserProvider currentUserProvider;

    @BeforeEach
    void confirmProductionStockAdapterIsWired() {
        assertInstanceOf(InventoryStockWritePortAdapter.class, stockWritePort);
        when(currentUserProvider.getCurrentUserId()).thenReturn("s19-real-stock-test");
    }

    @Test
    @WithMockUser(username = "s19-real-stock-test", roles = "ADMIN")
    void receivingRouteWritesRealStockAndPersistsTheOrder() throws Exception {
        TestFixture fixture = createFixture("SUCCESS");
        assertTrue(locations.existsByCode(fixture.locationCode()));

        String firstMovementId = objectMapper.readTree(mockMvc.perform(
                        post("/api/admin/procurement/receiving/{orderId}/receive-line", fixture.orderId())
                        .contentType("application/json")
                        .content("{\"lineIndex\":0,\"quantity\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn().getResponse().getContentAsString()).get("movementId").asText();

        String secondMovementId = objectMapper.readTree(mockMvc.perform(
                        post("/api/admin/procurement/receiving/{orderId}/receive-line", fixture.orderId())
                        .contentType("application/json")
                        .content("{\"lineIndex\":0,\"quantity\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn().getResponse().getContentAsString()).get("movementId").asText();

        var persistedOrder = purchaseOrders.findById(fixture.orderId());
        assertEquals(PurchaseOrderStatus.RECEIVING, persistedOrder.status());
        assertEquals(3.0, persistedOrder.lines().get(0).receivedQuantity());

        var balance = balances.findByProductIdAndLocationCodeAndUnit(
                fixture.productId(), fixture.locationCode(), "piece").orElseThrow();
        assertEquals(3.0, balance.getCurrentQuantity());

        List<StockMovementJpa> receiptMovements = movements.findByProduct_Id(fixture.productId()).stream()
                .filter(movement -> fixture.orderId().toString().equals(movement.getReferenceId()))
                .toList();
        assertEquals(2, receiptMovements.size());
        assertEquals(2, receiptMovements.stream().map(StockMovementJpa::getId).distinct().count());
        assertEquals(2, List.of(firstMovementId, secondMovementId).stream().distinct().count());
        assertTrue(receiptMovements.stream().map(StockMovementJpa::getId).toList()
                .containsAll(List.of(firstMovementId, secondMovementId)));
        assertFalse(fixture.orderId().toString().equals(firstMovementId));
        assertFalse(fixture.orderId().toString().equals(secondMovementId));
        var receiptTraces = mutationTraceGraph.getRecentTraces(100).stream()
                .filter(trace -> fixture.productId().equals(trace.productId()))
                .filter(trace -> "purchaseReceipt".equals(trace.operation()))
                .filter(trace -> "PURCHASE_RECEIPT".equals(trace.originType()))
                .toList();
        assertEquals(2, receiptTraces.size());
        receiptTraces.forEach(trace -> {
            assertEquals(WritePathCategory.COMMAND_WRITE, trace.category());
            assertEquals(WriteContext.PURCHASE_RECEIPT, trace.context());
        });
        assertEquals(3.0, receiptMovements.stream().mapToDouble(StockMovementJpa::getQuantite).sum());
        receiptMovements.forEach(movement -> {
            assertEquals("piece", movement.getUnite());
            assertEquals(fixture.locationCode(), movement.getToLocation().getCode());
        });

        List<String> correlations = intentLogs.findByKind("PURCHASE_RECEIPT", PageRequest.of(0, 100))
                .getContent().stream()
                .filter(intent -> "s19-real-stock-test".equals(intent.getUserId()))
                .filter(intent -> intent.getPayload().contains(fixture.orderId().toString()))
                .map(IntentLogJpa::getCorrelationId)
                .toList();
        assertEquals(2, correlations.size());
        assertEquals(2, correlations.stream().distinct().count());

        assertEquals(2, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ? and reference_id = ?",
                Integer.class, fixture.productId(), fixture.orderId().toString()));
        assertEquals(3.0, jdbcTemplate.queryForObject(
                "select sum(b.current_quantity) from stock_balances b "
                        + "join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ? and b.base_unit = ?",
                Double.class, fixture.productId(), fixture.locationCode(), "piece"));
    }

    @Test
    @WithMockUser(username = "s19-real-stock-test", roles = "ADMIN")
    void realStockMovementRollsBackWhenPurchaseOrderPersistenceFails() throws Exception {
        TestFixture fixture = createFixture("ROLLBACK");
        jdbcTemplate.execute("create trigger fail_receiving_order_update before insert on purchase_order_lines "
                + "when new.purchase_order_id = '" + fixture.orderId() + "' begin "
                + "select raise(abort, 'simulated purchase-order persistence failure'); end");

        int responseStatus = mockMvc.perform(post(
                        "/api/admin/procurement/receiving/{orderId}/receive-line", fixture.orderId())
                        .contentType("application/json")
                        .content("{\"lineIndex\":0,\"quantity\":2}"))
                .andReturn().getResponse().getStatus();
        assertTrue(responseStatus >= 400);

        var persistedOrder = purchaseOrders.findById(fixture.orderId());
        assertEquals(PurchaseOrderStatus.APPROVED, persistedOrder.status());
        assertEquals(0.0, persistedOrder.lines().get(0).receivedQuantity());
        assertFalse(balances.findByProductIdAndLocationCode(fixture.productId(), fixture.locationCode()).isPresent());
        assertEquals(0, movements.findByProduct_Id(fixture.productId()).size());
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where product_id = ? and reference_id = ?",
                Integer.class, fixture.productId(), fixture.orderId().toString()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from stock_balances b join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ?",
                Integer.class, fixture.productId(), fixture.locationCode()));
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from purchase_order_lines where purchase_order_id = ? and received_quantity = 0",
                Integer.class, fixture.orderId().toString()));
        assertEquals(PurchaseOrderStatus.APPROVED.name(), jdbcTemplate.queryForObject(
                "select status from purchase_orders where id = ?", String.class, fixture.orderId().toString()));
        jdbcTemplate.execute("drop trigger fail_receiving_order_update");
    }

    private TestFixture createFixture(String suffix) {
        String productId = "PRODUCT-" + suffix + "-" + UUID.randomUUID().toString().substring(0, 8);

        StockLocationJpa storeRoot = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        storeRoot.setChildren(new ArrayList<>());
        StockLocationJpa location = locationFactory.createChild(
                storeRoot, "RCV-" + UUID.randomUUID().toString().substring(0, 8), LocationKind.STORAGE_AREA);
        locations.saveAndFlush(location);
        String locationCode = location.getCode();
        assertTrue(locations.existsByCode(locationCode));

        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku(productId);
        product.setNom("Receiving integration " + suffix);
        product.setBaseUnit("piece");
        product.setPrixAchat(new BigDecimal("1.000"));
        product.setPrixVente(new BigDecimal("2.000"));
        product.setActif(true);
        product.setDateCreation(LocalDateTime.now());
        products.saveAndFlush(product);

        PurchaseOrder order = new PurchaseOrder(
                PurchaseOrderId.generate(), SupplierId.generate(), locationCode, "TND",
                List.of(new PurchaseOrderLine(productId, "piece", 5, new BigDecimal("1.000"))), "s19-test");
        order.submit();
        order.approve();
        purchaseOrders.save(order);

        return new TestFixture(order.id(), productId, locationCode);
    }

    private record TestFixture(PurchaseOrderId orderId, String productId, String locationCode) {}
}
