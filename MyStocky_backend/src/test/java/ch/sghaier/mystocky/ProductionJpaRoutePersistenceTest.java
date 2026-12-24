package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitPriceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitPriceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationAvailabilityService;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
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
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ProductionJpaRoutePersistenceTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-prod-jpa-" + UUID.randomUUID() + ".db").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
    }

    @AfterAll
    static void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        try {
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException ignored) {
            // The context closes its SQLite pool at class teardown; cleanup is best-effort on Windows.
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JpaCategoryRepository categories;
    @Autowired private JpaCompanySettingsRepository companySettingsRepository;
    @Autowired private JpaProductUnitPriceRepository productUnitPrices;
    @Autowired private JpaStockLocationRepository stockLocations;

    @MockBean private ReservationAvailabilityService reservationAvailabilityService;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private StockWritePort stockWritePort;

    @Test
    @WithMockUser(username = "s194-admin", roles = "ADMIN")
    void procurementListRoutesWorkAfterSchemaMigration() throws Exception {
        mockMvc.perform(get("/api/admin/procurement/suppliers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(get("/api/admin/procurement/purchase-orders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
    }

    @Test
    @WithMockUser(username = "s194-admin", roles = "ADMIN")
    void activeProcurementReturnTransferAndReservationRoutesReadBackFromSqlite() throws Exception {
        when(reservationAvailabilityService.getAvailableQuantity(anyString(), anyString())).thenReturn(20.0);
        when(currentUserProvider.getCurrentUserId()).thenReturn("s194-admin");
        StockLocationJpa receivingLocation = new StockLocationJpa();
        receivingLocation.setId(UUID.randomUUID().toString());
        receivingLocation.setCode("STORE-A");
        receivingLocation.setLabel("Production route receiving location");
        receivingLocation.setType(LocationType.STORE);
        receivingLocation.setKind(LocationKind.STORAGE_AREA);
        receivingLocation.setActive(true);
        stockLocations.saveAndFlush(receivingLocation);

        JsonNode supplier = createAndReadBack("/api/admin/procurement/suppliers",
                """
                {"name":"Gate Supplier","code":"S194-%s","matriculeFiscal":"TN1234567",
                 "contactEmail":"gate@example.test","phone":"20000000"}
                """.formatted(UUID.randomUUID().toString().substring(0, 8)));
        String supplierId = supplier.path("id").asText();
        assertRowExists("procurement_suppliers", supplierId);

        JsonNode purchaseOrder = createAndReadBack("/api/admin/procurement/purchase-orders",
                """
                {"supplierId":"%s","locationCode":"STORE-A","currency":"TND",
                 "lines":[{"productId":"P-S194","unit":"PIECE","quantity":2,
                 "unitPrice":10,"discountType":"NONE","discountValue":0,
                 "vatApplicable":false,"vatRate":0}]}
                """.formatted(supplierId));
        String purchaseOrderId = purchaseOrder.path("id").asText();
        assertRowExists("purchase_orders", purchaseOrderId);
        assertEquals(supplierId, jdbcTemplate.queryForObject(
                "SELECT supplier_id FROM purchase_orders WHERE id = ?", String.class, purchaseOrderId));
        assertEquals("STORE-A", jdbcTemplate.queryForObject(
                "SELECT location_code FROM purchase_orders WHERE id = ?", String.class, purchaseOrderId));
        assertEquals("DRAFT", jdbcTemplate.queryForObject(
                "SELECT status FROM purchase_orders WHERE id = ?", String.class, purchaseOrderId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM purchase_order_lines WHERE purchase_order_id = ?", Integer.class, purchaseOrderId));
        assertEquals("P-S194", jdbcTemplate.queryForObject(
                "SELECT product_id FROM purchase_order_lines WHERE purchase_order_id = ?", String.class, purchaseOrderId));
        assertEquals(2.0, purchaseOrder.path("lines").get(0).path("orderedQuantity").asDouble());
        assertEquals(10.0, purchaseOrder.path("lines").get(0).path("unitPriceHT").asDouble());

        mockMvc.perform(post("/api/admin/procurement/purchase-orders/{id}/submit", purchaseOrderId))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/procurement/purchase-orders/{id}/approve", purchaseOrderId))
                .andExpect(status().isOk());
        jdbcTemplate.execute("create table if not exists receiving_route_stock_probe (id varchar(100) primary key)");
        when(stockWritePort.recordReceipt(anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString()))
                .thenAnswer(invocation -> {
                    jdbcTemplate.update("insert into receiving_route_stock_probe(id) values (?)", "receipt-" + purchaseOrderId);
                    return StockWritePort.ReceiptResult.success("movement-" + purchaseOrderId);
                });
        mockMvc.perform(post("/api/admin/procurement/receiving/{orderId}/receive-line", purchaseOrderId)
                        .contentType("application/json")
                        .content("{\"lineIndex\":0,\"quantity\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.movementId").value("movement-" + purchaseOrderId));
        assertEquals("RECEIVING", jdbcTemplate.queryForObject(
                "SELECT status FROM purchase_orders WHERE id = ?", String.class, purchaseOrderId));
        assertEquals(1.0, jdbcTemplate.queryForObject(
                "SELECT received_quantity FROM purchase_order_lines WHERE purchase_order_id = ?", Double.class, purchaseOrderId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM receiving_route_stock_probe", Integer.class));

        doAnswer(invocation -> {
                    jdbcTemplate.update("insert into receiving_route_stock_probe(id) values (?)", "failed-" + purchaseOrderId);
                    return StockWritePort.ReceiptResult.failure("simulated stock write failure");
                }).when(stockWritePort).recordReceipt(
                        anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString());
        mockMvc.perform(post("/api/admin/procurement/receiving/{orderId}/receive-line", purchaseOrderId)
                        .contentType("application/json")
                        .content("{\"lineIndex\":0,\"quantity\":1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error").value("simulated stock write failure"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM receiving_route_stock_probe", Integer.class));
        assertEquals(1.0, jdbcTemplate.queryForObject(
                "SELECT received_quantity FROM purchase_order_lines WHERE purchase_order_id = ?", Double.class, purchaseOrderId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM intent_logs WHERE kind = 'PURCHASE_RECEIPT'", Integer.class));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(DISTINCT correlation_id) FROM intent_logs WHERE kind = 'PURCHASE_RECEIPT'", Integer.class));

        JsonNode returnOrder = createAndReadBack("/api/admin/returns",
                """
                {"direction":"VENDOR_RETURN","locationCode":"STORE-A","createdBy":"s194-admin",
                 "lines":[{"productId":"P-S194","unit":"PIECE","quantity":1,
                 "originalMovementId":"S194-MOVE","reason":"verification"}]}
                """
        , "returnOrderId");
        assertRowExists("return_orders", returnOrder.path("returnOrderId").asText());

        JsonNode transferOrder = createAndReadBack("/api/admin/transfers",
                """
                {"sourceLocation":"STORE-A","destinationLocation":"STORE-B","createdBy":"s194-admin",
                 "lines":[{"productId":"P-S194","unit":"PIECE","quantity":1}]}
                """
        , "transferId");
        assertRowExists("transfer_orders", transferOrder.path("transferId").asText());

        JsonNode reservation = createAndReadBack("/api/admin/inventory/reservations",
                """
                {"productId":"P-S194","unit":"PIECE","locationCode":"STORE-A",
                 "quantity":1,"expiresInSeconds":3600,"contextType":"SYSTEM","contextId":"S194"}
                """
        , "id");
        assertRowExists("inventory_reservations", reservation.path("id").asText());
    }

    @Test
    @WithMockUser(username = "s194-product", roles = "ADMIN")
    void productUpdateAndUnitConfigurationUseTheVerticalUseCasesAndPersistToSqlite() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("s194-product");
        CompanySettingsJpa fiscalSettings = new CompanySettingsJpa();
        fiscalSettings.setId("s194-fiscal-settings");
        fiscalSettings.setCompanyName("Synthetic S194 Company");
        fiscalSettings.setCountry("TN");
        fiscalSettings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(fiscalSettings);
        CategoryJpa category = new CategoryJpa();
        category.setId("CAT-S194-" + UUID.randomUUID());
        category.setName("Product pilot");
        category.setActive(true);
        categories.save(category);

        String sku = "SKU-S194-" + UUID.randomUUID().toString().substring(0, 8);
        MvcResult created = mockMvc.perform(post("/api/produits")
                        .contentType("application/json")
                        .content("""
                                {"sku":"%s","nom":"Pilot product","categorieId":"%s",
                                 "taxCode":"EXO_0",
                                 "prix":{"prixAchat":1.000,"prixVente":2.000,"devise":"TND","tvaApplicable":false}}
                                """.formatted(sku, category.getId())))
                .andReturn();
        String createdBody = created.getResponse().getContentAsString();
        assertEquals(201, created.getResponse().getStatus(), "POST /api/produits: " + createdBody);
        String productId = objectMapper.readTree(createdBody).path("id").asText();
        assertRowExists("products", productId);

        mockMvc.perform(put("/api/produits/{id}", productId)
                        .contentType("application/json")
                        .content("""
                                {"sku":"%s","nom":"Pilot product updated","categorieId":"%s",
                                 "taxCode":"EXO_0","prix":{"devise":"TND"}}
                                """.formatted(sku, category.getId())))
                .andExpect(result -> assertEquals(200, result.getResponse().getStatus(),
                        "PUT /api/produits/" + productId + ": " + result.getResponse().getContentAsString()))
                .andExpect(jsonPath("$.nom").value("Pilot product updated"));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT pricing_schema_version FROM products WHERE id = ?", Integer.class, productId));
        assertEquals(1000L, jdbcTemplate.queryForObject(
                "SELECT prix_achat_minor FROM products WHERE id = ?", Long.class, productId));
        assertEquals(2000L, jdbcTemplate.queryForObject(
                "SELECT prix_vente_minor FROM products WHERE id = ?", Long.class, productId));

        mockMvc.perform(put("/api/produits/{id}/unit-hierarchy", productId)
                        .contentType("application/json")
                        .content("""
                                {"baseUnit":"piece","rules":[{"fromUnit":"carton","toUnit":"piece","factor":24}],
                                 "salePrices":{"carton":25},"purchasePrices":{}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.salePrices.carton").value(25));

        String attributes = jdbcTemplate.queryForObject("SELECT attributs FROM products WHERE id = ?", String.class, productId);
        JsonNode persistedAttributes = objectMapper.readTree(attributes);
        assertEquals("piece", persistedAttributes.path("unitSystem").path("baseUnit").asText());
        assertEquals(24, persistedAttributes.path("unitSystem").path("rules").get(0).path("factor").asInt());
        List<ProductUnitPriceJpa> persistedPrices = productUnitPrices
                .findAllByProductIdOrderByUnitCodeAscPriceKindAsc(productId);
        assertEquals(1, persistedPrices.size());
        ProductUnitPriceJpa persistedCartonPrice = persistedPrices.get(0);
        assertEquals("carton", persistedCartonPrice.getUnitCode());
        assertEquals("SALE", persistedCartonPrice.getPriceKind());
        assertEquals(25_000L, persistedCartonPrice.getAmountMinor());
        assertEquals("TND", persistedCartonPrice.getCurrencyCode());
        assertEquals(3, persistedCartonPrice.getCurrencyScale());
        assertEquals("TTC", persistedCartonPrice.getPriceBasis());
    }

    private JsonNode createAndReadBack(String endpoint, String payload) throws Exception {
        return createAndReadBack(endpoint, payload, "id");
    }

    private JsonNode createAndReadBack(String endpoint, String payload, String idField) throws Exception {
        MvcResult create = mockMvc.perform(post(endpoint)
                        .contentType("application/json")
                        .content(payload))
                .andReturn();
        String responseBody = create.getResponse().getContentAsString();
        assertTrue(create.getResponse().getStatus() >= 200 && create.getResponse().getStatus() < 300,
                "POST " + endpoint + " returned HTTP " + create.getResponse().getStatus()
                        + ": " + responseBody);
        JsonNode created = objectMapper.readTree(responseBody);
        String id = created.path(idField).asText();
        assertNotNull(id);
        MvcResult read = mockMvc.perform(get(endpoint + "/" + id))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(read.getResponse().getContentAsString());
    }

    private void assertRowExists(String table, String id) {
        Integer rows = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM " + table + " WHERE id = ?", Integer.class, id);
        assertEquals(1, rows, "Expected persisted row in " + table + " for " + id);
    }
}
