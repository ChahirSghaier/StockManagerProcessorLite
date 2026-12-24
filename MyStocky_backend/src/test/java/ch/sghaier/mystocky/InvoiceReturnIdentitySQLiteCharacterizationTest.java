package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.services.facture.FactureService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.ProduitService;
import ch.sghaier.mystocky.procurement.internal.SupplierService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.sql.DataSource;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
        "JWT_SECRET=s19-invoice-return-characterization"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class InvoiceReturnIdentitySQLiteCharacterizationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-invoice-return-identity-" + UUID.randomUUID() + ".db")
                .toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "2");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DataSource dataSource;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private LocationFactory locationFactory;
    @Autowired private JpaCategoryRepository categories;
    @Autowired private JpaCompanySettingsRepository companySettingsRepository;
    @Autowired private JpaStockLocationRepository locations;
    @Autowired private ProduitService produitService;
    @Autowired private FactureService factureService;
    @Autowired private SupplierService supplierService;
    @Autowired private StockWriteService stockWriter;
    @MockBean private CurrentUserProvider currentUserProvider;

    @AfterAll
    void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        try {
            if (dataSource instanceof HikariDataSource hikariDataSource) hikariDataSource.close();
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException ignored) {
            // SQLite may release the temporary files after Spring closes the context.
        }
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void eachPartialReturnHasStablePublicIdentityAndDistinctStockMovements() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        FactureResponse invoice = createSale(fixture, userId);
        String invoiceId = invoice.getId();

        assertEquals("VALIDEE", jdbcTemplate.queryForObject(
                "select statut from invoices where id = ?", String.class, invoiceId));
        assertEquals(10.0, stockBalance(fixture.productId(), fixture.locationCode()));

        JsonNode first = postReturn(invoiceId, fixture, 2.0);
        String firstReturnId = newReturnId(first, List.of());
        String persistedReturnId = jdbcTemplate.queryForObject(
                "select return_id from invoice_returns where invoice_id = ?",
                String.class, invoiceId);
        assertEquals(firstReturnId, persistedReturnId);
        String firstEntryKey = stockKey(firstReturnId, fixture.productId(), fixture.locationCode(), "ENTRY");
        assertEquals(1, movementCount(firstEntryKey));
        assertEquals(2.0, movementQuantity(firstEntryKey));
        assertNotEquals(firstReturnId, movementId(firstEntryKey));
        assertEquals(12.0, stockBalance(fixture.productId(), fixture.locationCode()));

        JsonNode second = postReturn(invoiceId, fixture, 1.0);
        String secondReturnId = newReturnId(second, List.of(firstReturnId));
        assertNotEquals(firstReturnId, secondReturnId);
        assertEquals(secondReturnId, jdbcTemplate.queryForObject(
                "select return_id from invoice_returns where invoice_id = ? and quantite = 1.0 and actif = 1",
                String.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where invoice_id = ? and actif = 1",
                Integer.class, invoiceId));
        assertEquals(3.0, activeReturnedQuantity(invoiceId));

        String secondEntryKey = stockKey(secondReturnId, fixture.productId(), fixture.locationCode(), "ENTRY");
        assertEquals(1, movementCount(firstEntryKey));
        assertEquals(1, movementCount(secondEntryKey));
        assertEquals(1.0, movementQuantity(secondEntryKey));
        assertNotEquals(secondReturnId, movementId(secondEntryKey));
        assertEquals(13.0, stockBalance(fixture.productId(), fixture.locationCode()));

        MvcResult cancel = mockMvc.perform(patch(
                        "/api/factures/{invoiceId}/retours/{returnId}/annulation", invoiceId, firstReturnId)
                        .contentType("application/json")
                        .content("{\"motif\":\"A2 public return id\"}"))
                .andReturn();
        assertEquals(200, cancel.getResponse().getStatus(), cancel.getResponse().getContentAsString());
        assertEquals(0, jdbcTemplate.queryForObject(
                "select actif from invoice_returns where return_id = ?", Integer.class, firstReturnId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where invoice_id = ? and actif = 1",
                Integer.class, invoiceId));
        assertEquals(1.0, activeReturnedQuantity(invoiceId));
        String firstExitKey = stockKey(firstReturnId, fixture.productId(), fixture.locationCode(), "EXIT");
        assertEquals(1, movementCount(firstExitKey));
        assertEquals(2.0, movementQuantity(firstExitKey));
        assertNotEquals(firstReturnId, movementId(firstExitKey));
        assertEquals(11.0, stockBalance(fixture.productId(), fixture.locationCode()));

        JsonNode third = postReturn(invoiceId, fixture, 1.0);
        String thirdReturnId = newReturnId(third, List.of(firstReturnId, secondReturnId));
        assertNotEquals(firstReturnId, thirdReturnId);
        assertNotEquals(secondReturnId, thirdReturnId);
        assertEquals(thirdReturnId, jdbcTemplate.queryForObject(
                "select return_id from invoice_returns where invoice_id = ? and quantite = 1.0 "
                        + "and actif = 1 and return_id <> ?",
                String.class, invoiceId, secondReturnId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where invoice_id = ? and actif = 1",
                Integer.class, invoiceId));
        assertEquals(2.0, activeReturnedQuantity(invoiceId));
        String thirdEntryKey = stockKey(thirdReturnId, fixture.productId(), fixture.locationCode(), "ENTRY");
        assertEquals(1, movementCount(thirdEntryKey));
        assertEquals(1.0, movementQuantity(thirdEntryKey));
        assertNotEquals(thirdReturnId, movementId(thirdEntryKey));
        assertEquals(3, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where idempotency_key like 'SRC:%:ENTRY' and product_id = ?",
                Integer.class, fixture.productId()));
        assertEquals(4, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where idempotency_key like 'SRC:%' and product_id = ?",
                Integer.class, fixture.productId()));
        assertEquals(12.0, stockBalance(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void createRollsBackRealStockEntryWhenReturnPersistenceFails() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        String invoiceId = createSale(fixture, userId).getId();
        String trigger = "fail_invoice_return_insert";
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON invoice_returns "
                + "BEGIN SELECT RAISE(ABORT, 'forced return insert failure'); END");

        try {
            MvcResult response = mockMvc.perform(post("/api/factures/{invoiceId}/retours", invoiceId)
                            .contentType("application/json")
                            .content(objectMapper.writeValueAsString(returnRequest(fixture, 2.0))))
                    .andReturn();
            assertTrue(response.getResponse().getStatus() >= 500,
                    "Persistence fault should fail the HTTP mutation: " + response.getResponse().getContentAsString());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where invoice_id = ?", Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where idempotency_key like 'SRC:%:ENTRY' "
                        + "and product_id = ?", Integer.class, fixture.productId()));
        assertEquals(10.0, stockBalance(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void cancellationRollsBackRealStockExitWhenReturnUpdateFails() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        String invoiceId = createSale(fixture, userId).getId();
        String returnId = newReturnId(postReturn(invoiceId, fixture, 2.0), List.of());
        String entryKey = stockKey(returnId, fixture.productId(), fixture.locationCode(), "ENTRY");
        assertEquals(12.0, stockBalance(fixture.productId(), fixture.locationCode()));
        String trigger = "fail_invoice_return_cancel";
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE OF actif ON invoice_returns "
                + "WHEN OLD.actif = 1 AND NEW.actif = 0 "
                + "BEGIN SELECT RAISE(ABORT, 'forced return cancellation failure'); END");

        try {
            MvcResult response = mockMvc.perform(patch(
                            "/api/factures/{invoiceId}/retours/{returnId}/annulation", invoiceId, returnId)
                            .contentType("application/json")
                            .content("{\"motif\":\"A2 rollback\"}"))
                    .andReturn();
            assertTrue(response.getResponse().getStatus() >= 500,
                    "Persistence fault should fail the HTTP mutation: " + response.getResponse().getContentAsString());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }
        assertEquals(1, jdbcTemplate.queryForObject(
                "select actif from invoice_returns where return_id = ?", Integer.class, returnId));
        assertEquals(1, movementCount(entryKey));
        assertEquals(0, movementCount(stockKey(returnId, fixture.productId(), fixture.locationCode(), "EXIT")));
        assertEquals(12.0, stockBalance(fixture.productId(), fixture.locationCode()));
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void supplierReturnIsIdempotentAndNeverRewritesInvoiceAndCancellationTracksReverseMovement() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        FactureResponse invoice = createPurchase(fixture, userId);
        String invoiceId = invoice.getId();
        Double originalLineQuantity = jdbcTemplate.queryForObject(
                "select quantite from invoice_lines where invoice_id = ?", Double.class, invoiceId);
        Double originalInvoiceAmount = jdbcTemplate.queryForObject(
                "select montant_ttc from invoices where id = ?", Double.class, invoiceId);
        double originalStock = stockBalance(fixture.productId(), fixture.locationCode());
        String key = "A2-SUPPLIER-RETURN-" + UUID.randomUUID();

        JsonNode first = postReturn(invoiceId, fixture, 2.0, key);
        JsonNode replay = postReturn(invoiceId, fixture, 2.0, key);
        String movementKey = stockKey(key, fixture.productId(), fixture.locationCode(), "EXIT");
        MvcResult conflictingReplay = mockMvc.perform(post("/api/factures/{invoiceId}/retours", invoiceId)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(returnRequest(fixture, 3.0, key))))
                .andReturn();

        assertEquals(409, conflictingReplay.getResponse().getStatus());
        assertEquals(1, movementCount(movementKey));
        assertEquals(1, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where invoice_id = ?", Integer.class, invoiceId));
        assertEquals(key, newReturnId(first, List.of()));
        assertEquals(key, newReturnId(replay, List.of()));
        assertEquals(movementId(movementKey), first.path("body").path("historiqueRetours")
                .get(0).path("stockMovementId").asText());
        assertEquals(movementId(movementKey), jdbcTemplate.queryForObject(
                "select stock_movement_id from invoice_returns where return_id = ?", String.class, key));
        assertEquals(originalLineQuantity, jdbcTemplate.queryForObject(
                "select quantite from invoice_lines where invoice_id = ?", Double.class, invoiceId));
        assertEquals(originalInvoiceAmount, jdbcTemplate.queryForObject(
                "select montant_ttc from invoices where id = ?", Double.class, invoiceId));
        assertEquals(originalStock - 2.0, stockBalance(fixture.productId(), fixture.locationCode()));

        MvcResult cancelled = mockMvc.perform(patch(
                        "/api/factures/{invoiceId}/retours/{returnId}/annulation", invoiceId, key)
                        .contentType("application/json")
                        .content("{\"motif\":\"A2 supplier return cancellation\"}"))
                .andReturn();
        assertEquals(200, cancelled.getResponse().getStatus(), cancelled.getResponse().getContentAsString());
        MvcResult cancellationReplay = mockMvc.perform(patch(
                        "/api/factures/{invoiceId}/retours/{returnId}/annulation", invoiceId, key)
                        .contentType("application/json")
                        .content("{\"motif\":\"A2 supplier return cancellation\"}"))
                .andReturn();
        assertEquals(200, cancellationReplay.getResponse().getStatus(),
                cancellationReplay.getResponse().getContentAsString());
        String reverseKey = stockKey(key, fixture.productId(), fixture.locationCode(), "ENTRY");
        assertEquals(1, movementCount(reverseKey));
        assertEquals(movementId(reverseKey), jdbcTemplate.queryForObject(
                "select cancellation_movement_id from invoice_returns where return_id = ?", String.class, key));
        assertEquals(originalStock, stockBalance(fixture.productId(), fixture.locationCode()));
        assertEquals(originalLineQuantity, jdbcTemplate.queryForObject(
                "select quantite from invoice_lines where invoice_id = ?", Double.class, invoiceId));
        assertEquals(originalInvoiceAmount, jdbcTemplate.queryForObject(
                "select montant_ttc from invoices where id = ?", Double.class, invoiceId));
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void supplierReturnStockFailureDoesNotPersistReturn() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        FactureResponse invoice = createPurchase(fixture, userId);
        String key = "A2-SUPPLIER-RETURN-FAIL-" + UUID.randomUUID();
        String movementKey = stockKey(key, fixture.productId(), fixture.locationCode(), "EXIT");
        String trigger = "fail_supplier_return_stock";
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON stock_movements "
                + "WHEN NEW.idempotency_key = '" + movementKey + "' "
                + "BEGIN SELECT RAISE(ABORT, 'forced supplier return stock failure'); END");
        try {
            MvcResult response = mockMvc.perform(post("/api/factures/{invoiceId}/retours", invoice.getId())
                            .contentType("application/json")
                            .content(objectMapper.writeValueAsString(returnRequest(fixture, 1.0, key))))
                    .andReturn();
            assertTrue(response.getResponse().getStatus() >= 500,
                    "Stock failure must fail the return request: " + response.getResponse().getContentAsString());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }
        assertEquals(0, jdbcTemplate.queryForObject(
                "select count(*) from invoice_returns where return_id = ?", Integer.class, key));
        assertEquals(0, movementCount(movementKey));
    }

    @Test
    @WithMockUser(username = "s19-a2-admin", roles = "ADMIN")
    void failedSupplierReturnCancellationDoesNotPersistInverseMovementOrCancelReturn() throws Exception {
        String userId = "s19-a2-admin";
        when(currentUserProvider.getCurrentUserId()).thenReturn(userId);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Fixture fixture = createFixture();
        FactureResponse invoice = createPurchase(fixture, userId);
        String returnId = "A2-SUPPLIER-RETURN-CANCEL-" + UUID.randomUUID();
        postReturn(invoice.getId(), fixture, 1.0, returnId);
        String reverseKey = stockKey(returnId, fixture.productId(), fixture.locationCode(), "ENTRY");
        String trigger = "fail_supplier_return_cancel";
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE OF actif ON invoice_returns "
                + "WHEN OLD.actif = 1 AND NEW.actif = 0 "
                + "BEGIN SELECT RAISE(ABORT, 'forced supplier return cancellation failure'); END");
        try {
            MvcResult response = mockMvc.perform(patch(
                            "/api/factures/{invoiceId}/retours/{returnId}/annulation",
                            invoice.getId(), returnId)
                            .contentType("application/json")
                            .content("{\"motif\":\"A2 failed supplier cancellation\"}"))
                    .andReturn();
            assertTrue(response.getResponse().getStatus() >= 500,
                    "Persistence failure must fail supplier cancellation: "
                            + response.getResponse().getContentAsString());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }
        assertEquals(1, jdbcTemplate.queryForObject(
                "select actif from invoice_returns where return_id = ?", Integer.class, returnId));
        assertEquals(0, movementCount(reverseKey));
    }

    private Fixture createFixture() {
        ensureFiscalConfiguration();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        StockLocationJpa root = locations.findByCode("MAGASIN").orElseGet(() ->
                locations.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
        root.setChildren(new ArrayList<>());
        StockLocationJpa storageArea = locations.saveAndFlush(
                locationFactory.createChild(root, "A2-" + suffix + "-AREA", LocationKind.STORAGE_AREA));

        CategoryJpa category = new CategoryJpa();
        category.setId(UUID.randomUUID().toString());
        category.setName("A2 return characterization " + suffix);
        category.setDescription("SQLite return identity characterization");
        category.setActive(true);
        categories.saveAndFlush(category);

        String productId = produitService.createProduit(CreateProduitRequest.builder()
                .sku("A2-" + suffix)
                .nom("A2 return identity product " + suffix)
                .description("SQLite return identity characterization")
                .categorieId(category.getId())
                .taxCode("EXO_0")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("5"))
                        .prixVente(new BigDecimal("12"))
                        .devise("TND")
                        .build())
                .codeBarres("A2-" + suffix)
                .build(), "s19-a2-admin").getId();

        boolean seeded = stockWriter.writeStockChange(StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(productId)
                .sku(productId)
                .unite("piece")
                .localisationDestination(storageArea.getCode())
                .quantite(new BigDecimal("10"))
                .type(MovementType.IN)
                .origin("A2_TEST_SEED")
                .originType(OriginType.INVENTORY)
                .originId("A2-SEED-" + suffix)
                .idempotencyKey("A2-SEED-" + suffix)
                .timestamp(LocalDateTime.now())
                .build());
        assertTrue(seeded);
        assertEquals(10.0, stockBalance(productId, storageArea.getCode()));
        return new Fixture(productId, storageArea.getCode());
    }

    private void ensureFiscalConfiguration() {
        CompanySettingsJpa settings = companySettingsRepository.findById("test-fiscal-configuration")
                .orElseGet(CompanySettingsJpa::new);
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
    }

    private FactureResponse createSale(Fixture fixture, String userId) {
        BigDecimal price = new BigDecimal("12");
        FactureResponse invoice = factureService.creerEtTraiterFacture(CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("A2-VENTE-" + UUID.randomUUID())
                .fournisseur("A2 characterization customer")
                .dateEmission(LocalDate.now())
                .creationEnAttente(false)
                .lignes(List.of(LigneFactureRequest.builder()
                        .produitId(fixture.productId())
                        .nomProduit("A2 return identity product")
                        .quantite(5.0)
                        .unite("piece")
                        .localisation(fixture.locationCode())
                        .prixUnitaire(price)
                        .sousTotal(price.multiply(new BigDecimal("5")))
                        .build()))
                .build(), userId, false);
        assertEquals(10.0, stockBalance(fixture.productId(), fixture.locationCode()),
                "Creating a sale must not make the stock return test depend on payment");
        return invoice;
    }

    private FactureResponse createPurchase(Fixture fixture, String userId) {
        String supplierId = supplierService.create(
                "A2 return supplier", "A2-SUP-" + UUID.randomUUID(), "12345678A", null, null).toString();
        FactureResponse invoice = factureService.creerEtTraiterFacture(CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("A2-ACHAT-" + UUID.randomUUID())
                .fournisseurId(supplierId)
                .dateEmission(LocalDate.now())
                .creationEnAttente(false)
                .lignes(List.of(LigneFactureRequest.builder()
                        .produitId(fixture.productId())
                        .nomProduit("A2 return identity product")
                        .quantite(5.0)
                        .unite("piece")
                        .localisation(fixture.locationCode())
                        .prixUnitaire(new BigDecimal("5"))
                        .sousTotal(new BigDecimal("25"))
                        .build()))
                .build(), userId, false);
        return invoice;
    }

    private JsonNode postReturn(String invoiceId, Fixture fixture, double quantity) throws Exception {
        return postReturn(invoiceId, fixture, quantity, UUID.randomUUID().toString());
    }

    private JsonNode postReturn(String invoiceId, Fixture fixture, double quantity, String idempotencyKey)
            throws Exception {
        RetourFactureRequest request = returnRequest(fixture, quantity, idempotencyKey);
        MvcResult result = mockMvc.perform(post("/api/factures/{invoiceId}/retours", invoiceId)
                        .contentType("application/json")
                        .content(objectMapper.writeValueAsString(request)))
                .andReturn();
        assertEquals(200, result.getResponse().getStatus(), result.getResponse().getContentAsString());
        return objectMapper.createObjectNode()
                .put("httpStatus", result.getResponse().getStatus())
                .set("body", objectMapper.readTree(result.getResponse().getContentAsString()));
    }

    private RetourFactureRequest returnRequest(Fixture fixture, double quantity) {
        return returnRequest(fixture, quantity, UUID.randomUUID().toString());
    }

    private RetourFactureRequest returnRequest(Fixture fixture, double quantity, String idempotencyKey) {
        return RetourFactureRequest.builder()
                .produitId(fixture.productId())
                .unite("piece")
                .quantite(quantity)
                .ligneIndex(0)
                .localisation(fixture.locationCode())
                .motif("A2 partial return")
                .idempotencyKey(idempotencyKey)
                .build();
    }

    private String newReturnId(JsonNode response, List<String> previousIds) {
        for (JsonNode returned : response.path("body").path("historiqueRetours")) {
            String candidate = returned.path("id").asText();
            if (!candidate.isBlank() && !previousIds.contains(candidate)) {
                return candidate;
            }
        }
        throw new AssertionError("No new return id in response: " + response);
    }

    private String stockKey(String returnId, String productId, String locationCode, String movementType) {
        return "SRC:" + returnId + ":" + productId + ":" + locationCode + ":" + movementType;
    }

    private int movementCount(String key) {
        return jdbcTemplate.queryForObject(
                "select count(*) from stock_movements where idempotency_key = ?", Integer.class, key);
    }

    private double movementQuantity(String key) {
        return jdbcTemplate.queryForObject(
                "select quantite from stock_movements where idempotency_key = ?", Double.class, key);
    }

    private String movementId(String key) {
        return jdbcTemplate.queryForObject(
                "select id from stock_movements where idempotency_key = ?", String.class, key);
    }

    private double stockBalance(String productId, String locationCode) {
        return jdbcTemplate.queryForObject(
                "select b.current_quantity from stock_balances b "
                        + "join stock_locations l on l.id = b.location_id "
                        + "where b.product_id = ? and l.code = ?",
                Double.class, productId, locationCode);
    }

    private double activeReturnedQuantity(String invoiceId) {
        Double total = jdbcTemplate.queryForObject(
                "select sum(quantite) from invoice_returns where invoice_id = ? and actif = 1",
                Double.class, invoiceId);
        return total == null ? 0.0 : total;
    }

    private record Fixture(String productId, String locationCode) {}
}
