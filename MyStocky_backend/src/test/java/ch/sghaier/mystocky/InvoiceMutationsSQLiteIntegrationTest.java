package ch.sghaier.mystocky;

import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.SupplierRepository;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.services.SetupStateService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class InvoiceMutationsSQLiteIntegrationTest {
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "s194-invoice-mutations-" + UUID.randomUUID() + ".db").toAbsolutePath();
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
            // SQLite may keep files open until the Spring context has fully closed on Windows.
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private SupplierRepository supplierRepository;
    @Autowired private JpaProductRepository productRepository;
    @Autowired private JpaInvoiceLineRepository invoiceLineRepository;
    @Autowired private MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;
    @Autowired private JpaStockLocationRepository stockLocationRepository;
    @Autowired private JpaStockBalanceRepository stockBalanceRepository;
    @Autowired private JpaAgentDailySessionRepository agentDailySessionRepository;
    @Autowired private JpaCustomerRepository customerRepository;
    @MockBean private SetupStateService setupStateService;

    @Test
    @WithMockUser(username = "s194-invoice-admin", roles = "ADMIN")
    void invoiceMutationsForSalesAndPurchasePersistThroughHttpAndJpa() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);

        String saleId = createInvoice("VENTE", null, "S194-VTE-" + shortId(),
                """
                [{"serviceId":"SVC-S194","nomProduit":"Service de test","quantite":2,
                  "prixUnitaire":10,"horsStock":true}]
                """);
        assertInvoiceRow(saleId, "VENTE");
        assertEquals(1, lineCount(saleId));
        assertEquals(10.0, linePrice(saleId, 0));

        String purchaseSupplierId = createSupplier();
        String purchaseId = createInvoice("ACHAT", purchaseSupplierId, "S194-ACH-" + shortId(), "[]");
        assertInvoiceRow(purchaseId, "ACHAT");
        assertEquals(purchaseSupplierId, jdbcTemplate.queryForObject(
                "SELECT fournisseur_id FROM invoices WHERE id = ?", String.class, purchaseId));
        assertEquals(0, lineCount(purchaseId));

        String missingSupplierNumber = "S194-ACH-NO-SUPPLIER-" + shortId();
        mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content(invoiceJson("ACHAT", null, missingSupplierNumber, "[]")))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE numero_facture = ?", Integer.class, missingSupplierNumber));

        mockMvc.perform(put("/api/factures/{id}", purchaseId)
                        .contentType("application/json")
                        .content(invoiceJson("ACHAT", purchaseSupplierId, "S194-ACH-" + shortId(), "[]")))
                .andExpect(status().isOk());
        assertEquals("ACHAT", jdbcTemplate.queryForObject(
                "SELECT type FROM invoices WHERE id = ?", String.class, purchaseId));
        assertEquals(0, lineCount(purchaseId));

        mockMvc.perform(post("/api/factures/{id}/lignes", purchaseId)
                        .contentType("application/json")
                        .content("""
                                {"serviceId":"SVC-ACH-S194","nomProduit":"Prix absent",
                                 "quantite":1,"horsStock":true}
                                """))
                .andExpect(status().isBadRequest());
        assertEquals(0, lineCount(purchaseId));

        mockMvc.perform(post("/api/factures/{id}/lignes", purchaseId)
                        .contentType("application/json")
                        .content("""
                                {"serviceId":"SVC-ACH-S194","nomProduit":"Prix absent",
                                 "quantite":1,"prixUnitaire":null,"horsStock":true}
                                """))
                .andExpect(status().isBadRequest());
        assertEquals(0, lineCount(purchaseId));

        double purchaseTotalBeforeFailedWrite = invoiceTotal(purchaseId);
        jdbcTemplate.execute("CREATE TRIGGER reject_s194_invoice_line BEFORE INSERT ON invoice_lines "
                + "BEGIN SELECT RAISE(ABORT, 'simulated invoice line persistence failure'); END");
        try {
            mockMvc.perform(post("/api/factures/{id}/lignes", purchaseId)
                            .contentType("application/json")
                            .content("""
                                    {"serviceId":"SVC-ACH-S194-FAIL","nomProduit":"Echec transaction",
                                     "quantite":1,"prixUnitaire":7,"horsStock":true}
                                    """))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER reject_s194_invoice_line");
        }
        assertEquals(0, lineCount(purchaseId));
        assertEquals(purchaseTotalBeforeFailedWrite, invoiceTotal(purchaseId));

        mockMvc.perform(post("/api/factures/{id}/lignes", purchaseId)
                        .contentType("application/json")
                        .content("""
                                {"serviceId":"SVC-ACH-S194","nomProduit":"Frais d'achat",
                                 "quantite":1,"prixUnitaire":0,"horsStock":true}
                                """))
                .andExpect(status().isOk());
        assertEquals(1, lineCount(purchaseId));
        assertEquals(0.0, linePrice(purchaseId, 0));
        JsonNode purchaseZeroReadback = readInvoice(purchaseId);
        assertEquals(0, purchaseZeroReadback.path("lignes").get(0).path("prixUnitaire")
                .decimalValue().compareTo(BigDecimal.ZERO));

        mockMvc.perform(delete("/api/factures/{id}/lignes/0", purchaseId))
                .andExpect(status().isOk());
        assertEquals(0, lineCount(purchaseId));

        mockMvc.perform(put("/api/factures/{id}", saleId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-VTE-UPDATED-" + shortId(),
                                """
                                [{"serviceId":"SVC-S194","nomProduit":"Service mis a jour","quantite":1,
                                  "prixUnitaire":0,"horsStock":true}]
                                """)))
                .andExpect(status().isOk());
        assertEquals(1, lineCount(saleId));
        assertEquals(0.0, linePrice(saleId, 0));

        mockMvc.perform(post("/api/factures/{id}/lignes", saleId)
                        .contentType("application/json")
                        .content("""
                                {"serviceId":"SVC-S194-2","nomProduit":"Service ajoute","quantite":1,
                                 "prixUnitaire":5,"horsStock":true}
                                """))
                .andExpect(status().isOk());
        assertEquals(2, lineCount(saleId));

        mockMvc.perform(delete("/api/factures/{id}/lignes/0", saleId))
                .andExpect(status().isOk());
        assertEquals(1, lineCount(saleId));
        assertEquals(5.0, linePrice(saleId, 0));

        JsonNode saleReadback = readInvoice(saleId);
        assertEquals("VENTE", saleReadback.path("type").asText());
        assertEquals(1, saleReadback.path("lignes").size());
        assertEquals(0, saleReadback.path("lignes").get(0).path("prixUnitaire")
                .decimalValue().compareTo(new BigDecimal("5")));
        JsonNode purchaseReadback = readInvoice(purchaseId);
        assertEquals("ACHAT", purchaseReadback.path("type").asText());
        assertEquals(0, purchaseReadback.path("lignes").size());
    }

    @Test
    @WithMockUser(username = "s194-money-v2-invoice-admin", roles = "ADMIN")
    void newInvoiceAndAddedLinesSnapshotExactMoneyV2CostsWhilePutKeepsHistoricalSnapshots() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-MONEY-INVOICE-" + shortId();
        String productId = seedStock("S194-MONEY-INVOICE-PRODUCT", locationCode, 100.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setDevise("TND");
        product.setPrixAchat(new BigDecimal("777.777")); // Must not participate in v2 resolution.
        productRepository.saveAndFlush(product);

        configurePurchaseMoneyV2(productId, "10.500");
        String invoiceId = createInvoice("VENTE", null, "S194-MONEY-INVOICE-CREATE-" + shortId(),
                stockLine(productId, locationCode, 2));
        Long createdLineId = lineId(invoiceId, 0);
        assertPersistedCostExactly(createdLineId, "10.500", "21.000");
        jdbcTemplate.update("UPDATE invoice_lines SET cout_unitaire_ht = ?, cout_total_ht = ? WHERE id = ?",
                new BigDecimal("777.777"), new BigDecimal("1555.554"), createdLineId);
        var conflictingRepresentations = invoiceLineRepository.findById(createdLineId).orElseThrow();
        assertEquals(0, new BigDecimal("10.500").compareTo(conflictingRepresentations.getCoutUnitaireHT()));
        assertEquals(0, new BigDecimal("21.000").compareTo(conflictingRepresentations.getCoutTotalHT()));

        configurePurchaseMoneyV2(productId, "20.000");
        mockMvc.perform(post("/api/factures/{id}/lignes", invoiceId)
                        .contentType("application/json")
                        .content("""
                                {"produitId":"%s","nomProduit":"Ajout Money v2","quantite":3,
                                 "unite":"PIECE","localisation":"%s","prixUnitaire":10}
                                """.formatted(productId, locationCode)))
                .andExpect(status().isOk());
        Long addedLineId = lineId(invoiceId, 1);
        assertPersistedCostExactly(addedLineId, "20.000", "60.000");

        configurePurchaseMoneyV2(productId, "0.000");
        mockMvc.perform(post("/api/factures/{id}/lignes", invoiceId)
                        .contentType("application/json")
                        .content("""
                                {"produitId":"%s","nomProduit":"Tarif Money nul","quantite":1,
                                 "unite":"PIECE","localisation":"%s","prixUnitaire":10}
                                """.formatted(productId, locationCode)))
                .andExpect(status().isOk());
        Long zeroLineId = lineId(invoiceId, 2);
        assertPersistedCostExactly(zeroLineId, "0.000", "0.000");

        configurePurchaseMoneyV2(productId, "99.000");
        String retransmittedLines = """
                [{"lineId":%d,"produitId":"%s","nomProduit":"Création","quantite":2,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10},
                 {"lineId":%d,"produitId":"%s","nomProduit":"Ajout","quantite":3,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10},
                 {"lineId":%d,"produitId":"%s","nomProduit":"Zéro explicite","quantite":1,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                """.formatted(createdLineId, productId, locationCode, addedLineId, productId, locationCode,
                zeroLineId, productId, locationCode);
        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-MONEY-INVOICE-PUT-" + shortId(),
                                retransmittedLines)))
                .andExpect(status().isOk());

        assertEquals(createdLineId, lineId(invoiceId, 0));
        assertEquals(addedLineId, lineId(invoiceId, 1));
        assertEquals(zeroLineId, lineId(invoiceId, 2));
        assertPersistedCostExactly(createdLineId, "10.500", "21.000");
        assertPersistedCostExactly(addedLineId, "20.000", "60.000");
        assertPersistedCostExactly(zeroLineId, "0.000", "0.000");

        String quantityChangedLines = """
                [{"lineId":%d,"produitId":"%s","nomProduit":"Création","quantite":4,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10},
                 {"lineId":%d,"produitId":"%s","nomProduit":"Ajout","quantite":3,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10},
                 {"lineId":%d,"produitId":"%s","nomProduit":"Zéro explicite","quantite":1,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                """.formatted(createdLineId, productId, locationCode, addedLineId, productId, locationCode,
                zeroLineId, productId, locationCode);
        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-MONEY-INVOICE-QUANTITY-PUT-" + shortId(),
                                quantityChangedLines)))
                .andExpect(status().isOk());
        assertPersistedCostExactly(createdLineId, "10.500", "42.000");
        assertPersistedCostExactly(addedLineId, "20.000", "60.000");
        assertPersistedCostExactly(zeroLineId, "0.000", "0.000");
    }

    @Test
    @WithMockUser(username = "s194-money-v2-legacy-no-fallback", roles = "ADMIN")
    void absentMoneyV2TariffDoesNotUseLegacyProductPurchasePrice() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-MONEY-LEGACY-" + shortId();
        String productId = seedStock("S194-MONEY-LEGACY-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setDevise("TND");
        product.setPrixAchat(new BigDecimal("123.456"));
        productRepository.saveAndFlush(product);

        String invoiceId = createInvoice("VENTE", null, "S194-MONEY-LEGACY-INVOICE-" + shortId(),
                stockLine(productId, locationCode, 1));
        Long lineId = lineId(invoiceId, 0);

        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_unitaire_ht FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_total_ht FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cost_unit_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cost_total_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cost_currency_code FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertNull(invoiceLineRepository.findById(lineId).orElseThrow().getExactCostSnapshot());
    }

    @Test
    @WithMockUser(username = "s194-money-v2-invoice-inexact", roles = "ADMIN")
    void thousandthMoneyV2CostPersistsExactlyAndSqlFailureRollsBackInvoice() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-MONEY-INEXACT-" + shortId();
        String productId = seedStock("S194-MONEY-INEXACT-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setDevise("TND");
        product.setPrixAchat(new BigDecimal("888.888"));
        productRepository.saveAndFlush(product);
        configurePurchaseMoneyV2(productId, "10.001");
        String invoiceNumber = "S194-MONEY-THOUSANDTH-INVOICE-" + shortId();

        String preciseInvoiceId = createInvoice("VENTE", null, invoiceNumber,
                stockLine(productId, locationCode, 1));
        Long preciseLineId = lineId(preciseInvoiceId, 0);
        assertPersistedCostExactly(preciseLineId, "10.001", "10.001");

        configurePurchaseMoneyV2(productId, "10.500");
        String rejectedWriteNumber = "S194-MONEY-V2-SQL-ROLLBACK-" + shortId();
        jdbcTemplate.execute("CREATE TRIGGER reject_s194_money_v2_invoice_line BEFORE INSERT ON invoice_lines "
                + "BEGIN SELECT RAISE(ABORT, 'simulated Money v2 invoice line write failure'); END");
        try {
            mockMvc.perform(post("/api/factures")
                            .contentType("application/json")
                            .content(invoiceJson("VENTE", null, rejectedWriteNumber,
                                    stockLine(productId, locationCode, 1))))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER reject_s194_money_v2_invoice_line");
        }
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE numero_facture = ?", Integer.class, rejectedWriteNumber));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id "
                        + "WHERE i.numero_facture = ?", Integer.class, rejectedWriteNumber));
    }

    @Test
    @WithMockUser(username = "s194-money-v2-fractional-quantity", roles = "ADMIN")
    void fractionalQuantityPersistsExactMoneyV2UnitAndTotalCosts() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-MONEY-FRACTIONAL-" + shortId();
        String productId = seedStock("S194-MONEY-FRACTIONAL-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setDevise("TND");
        product.setBaseUnit("kg");
        product.setUnitSystem("kg");
        product.setAttributs("{\"unitSystem\":{\"baseUnit\":\"kg\",\"rules\":[]}}");
        productRepository.saveAndFlush(product);
        configurePurchaseMoneyV2(productId, "10.004");

        String invoiceId = createInvoice("VENTE", null, "S194-MONEY-FRACTIONAL-INVOICE-" + shortId(), """
                [{"produitId":"%s","nomProduit":"Quantité fractionnaire","quantite":0.25,
                  "unite":"kg","localisation":"%s","prixUnitaire":10}]
                """.formatted(productId, locationCode));
        Long lineId = lineId(invoiceId, 0);

        assertEquals(0.25, jdbcTemplate.queryForObject(
                "SELECT quantite FROM invoice_lines WHERE id = ?", Double.class, lineId));
        assertPersistedCostExactly(lineId, "10.004", "2.501");
        assertEquals(10004L, jdbcTemplate.queryForObject(
                "SELECT cost_unit_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
        assertEquals(2501L, jdbcTemplate.queryForObject(
                "SELECT cost_total_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
    }

    @Test
    @WithMockUser(username = "s194-money-v2-invoice-int64", roles = "ADMIN")
    void acceptsInt64MaximumAndRejectsTotalOverflowWithoutPersistingInvoice() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-MONEY-INT64-" + shortId();
        String productId = seedStock("S194-MONEY-INT64-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setDevise("TND");
        productRepository.saveAndFlush(product);
        configurePurchaseMoneyV2(productId, "9223372036854775.807");

        String maxInvoiceId = createInvoice("VENTE", null, "S194-MONEY-INT64-MAX-" + shortId(),
                stockLine(productId, locationCode, 1));
        Long maxLineId = lineId(maxInvoiceId, 0);
        assertEquals(Long.MAX_VALUE, jdbcTemplate.queryForObject(
                "SELECT cost_unit_amount_minor FROM invoice_lines WHERE id = ?", Long.class, maxLineId));
        assertPersistedCostExactly(maxLineId, "9223372036854775.807", "9223372036854775.807");

        String overflowNumber = "S194-MONEY-INT64-OVERFLOW-" + shortId();
        mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, overflowNumber,
                                stockLine(productId, locationCode, 2))))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE numero_facture = ?", Integer.class, overflowNumber));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id "
                        + "WHERE i.numero_facture = ?", Integer.class, overflowNumber));
    }

    @Test
    @WithMockUser(username = "s194-line-identity-admin", roles = "ADMIN")
    void updateKeepsPersistedLineIdentityAndHistoricalCostSnapshot() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-LINE-KEEP-" + shortId();
        String productId = seedStock("S194-LINE-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setPrixAchat(new BigDecimal("4.25"));
        product.setPrixVente(new BigDecimal("10.00"));
        product.setDevise("TND");
        product.setTauxTva(BigDecimal.ZERO);
        productRepository.saveAndFlush(product);

        String invoiceId = createInvoice("VENTE", null, "S194-LINE-KEEP-" + shortId(),
                stockLine(productId, locationCode, 2));
        Long originalLineId = lineId(invoiceId, 0);
        jdbcTemplate.update("UPDATE invoice_lines SET cout_unitaire_ht = ?, cout_total_ht = ? WHERE id = ?",
                new BigDecimal("12.5"), new BigDecimal("25.0"), originalLineId);
        product.setPrixAchat(new BigDecimal("99.00"));
        productRepository.saveAndFlush(product);

        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-KEEP-REPLAY-" + shortId(),
                                """
                                [{"lineId":%d,"produitId":"%s","nomProduit":"Ligne retransmise",
                                  "quantite":2,"unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                                """.formatted(originalLineId, productId, locationCode))))
                .andExpect(status().isOk());
        assertEquals(originalLineId, lineId(invoiceId, 0));
        assertMoneyColumn("cout_unitaire_ht", originalLineId, "12.5");
        assertMoneyColumn("cout_total_ht", originalLineId, "25.0");

        String updatedNumber = "S194-LINE-KEEP-UPDATED-" + shortId();
        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, updatedNumber,
                                """
                                [{"lineId":%d,"produitId":"%s","nomProduit":"Ligne modifiée",
                                  "quantite":3,"unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                                """.formatted(originalLineId, productId, locationCode))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lignes[0].lineId").value(originalLineId));

        assertEquals(1, lineCount(invoiceId));
        assertEquals(originalLineId, lineId(invoiceId, 0));
        assertEquals(3.0, jdbcTemplate.queryForObject(
                "SELECT quantite FROM invoice_lines WHERE id = ?", Double.class, originalLineId));
        assertMoneyColumn("cout_unitaire_ht", originalLineId, "12.5");
        assertMoneyColumn("cout_total_ht", originalLineId, "37.5");
    }

    @Test
    @WithMockUser(username = "s194-line-null-zero-admin", roles = "ADMIN")
    void updatePreservesAbsentAndZeroHistoricalCosts() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String locationCode = "S194-LINE-NULL-ZERO-" + shortId();
        String productId = seedStock("S194-LINE-NULL-ZERO-PRODUCT", locationCode, 10.0);
        ProductJpa product = productRepository.findById(productId).orElseThrow();
        product.setPrixAchat(new BigDecimal("4.25"));
        product.setPrixVente(new BigDecimal("10.00"));
        product.setDevise("TND");
        product.setTauxTva(BigDecimal.ZERO);
        productRepository.saveAndFlush(product);

        String invoiceId = createInvoice("VENTE", null, "S194-LINE-NULL-ZERO-" + shortId(), """
                [{"produitId":"%s","nomProduit":"Coût absent","quantite":1,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10},
                 {"produitId":"%s","nomProduit":"Coût zéro","quantite":1,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                """.formatted(productId, locationCode, productId, locationCode));
        Long absentCostLineId = lineId(invoiceId, 0);
        Long zeroCostLineId = lineId(invoiceId, 1);
        jdbcTemplate.update("UPDATE invoice_lines SET cout_unitaire_ht = NULL, cout_total_ht = NULL WHERE id = ?",
                absentCostLineId);
        jdbcTemplate.update("UPDATE invoice_lines SET cout_unitaire_ht = 0, cout_total_ht = 0 WHERE id = ?",
                zeroCostLineId);
        product.setPrixAchat(new BigDecimal("99.00"));
        productRepository.saveAndFlush(product);

        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-NULL-ZERO-UPDATED-" + shortId(), """
                                [{"lineId":%d,"produitId":"%s","nomProduit":"Coût absent",
                                  "quantite":1,"unite":"PIECE","localisation":"%s","prixUnitaire":10},
                                 {"lineId":%d,"produitId":"%s","nomProduit":"Coût zéro",
                                  "quantite":1,"unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                                """.formatted(absentCostLineId, productId, locationCode,
                                        zeroCostLineId, productId, locationCode))))
                .andExpect(status().isOk());

        assertEquals(absentCostLineId, lineId(invoiceId, 0));
        assertEquals(zeroCostLineId, lineId(invoiceId, 1));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_unitaire_ht FROM invoice_lines WHERE id = ?", String.class, absentCostLineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_total_ht FROM invoice_lines WHERE id = ?", String.class, absentCostLineId));
        assertMoneyColumn("cout_unitaire_ht", zeroCostLineId, "0");
        assertMoneyColumn("cout_total_ht", zeroCostLineId, "0");
    }

    @Test
    @WithMockUser(username = "s194-line-ownership-admin", roles = "ADMIN")
    void updateRejectsUnknownForeignAndDuplicateLineIdsWithoutChangingEitherInvoice() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String invoiceA = createInvoice("VENTE", null, "S194-LINE-A-" + shortId(),
                """
                [{"serviceId":"SVC-LINE-A","nomProduit":"Ligne A","quantite":1,
                  "prixUnitaire":10,"horsStock":true}]
                """);
        String invoiceB = createInvoice("VENTE", null, "S194-LINE-B-" + shortId(),
                """
                [{"serviceId":"SVC-LINE-B","nomProduit":"Ligne B","quantite":1,
                  "prixUnitaire":20,"horsStock":true}]
                """);
        Long lineA = lineId(invoiceA, 0);
        Long lineB = lineId(invoiceB, 0);
        String originalNumberA = jdbcTemplate.queryForObject(
                "SELECT numero_facture FROM invoices WHERE id = ?", String.class, invoiceA);

        String missingLineRequest = "[{\"lineId\":9223372036854770000,\"serviceId\":\"SVC-LINE-A\","
                + "\"nomProduit\":\"Ligne A\",\"quantite\":1,\"prixUnitaire\":10,\"horsStock\":true}]";
        mockMvc.perform(put("/api/factures/{id}", invoiceA)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-A-MISSING-" + shortId(), missingLineRequest)))
                .andExpect(status().isConflict());

        String foreignLineRequest = "[{\"lineId\":" + lineB + ",\"serviceId\":\"SVC-LINE-A\","
                + "\"nomProduit\":\"Ligne A\",\"quantite\":1,\"prixUnitaire\":10,\"horsStock\":true}]";
        mockMvc.perform(put("/api/factures/{id}", invoiceA)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-A-FOREIGN-" + shortId(), foreignLineRequest)))
                .andExpect(status().isConflict());

        String duplicateLineRequest = "[{\"lineId\":" + lineA + ",\"serviceId\":\"SVC-LINE-A\","
                + "\"nomProduit\":\"Ligne A\",\"quantite\":1,\"prixUnitaire\":10,\"horsStock\":true},"
                + "{\"lineId\":" + lineA + ",\"serviceId\":\"SVC-LINE-A-2\","
                + "\"nomProduit\":\"Doublon\",\"quantite\":1,\"prixUnitaire\":5,\"horsStock\":true}]";
        mockMvc.perform(put("/api/factures/{id}", invoiceA)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-A-DUPLICATE-" + shortId(), duplicateLineRequest)))
                .andExpect(status().isConflict());

        assertEquals(1, lineCount(invoiceA));
        assertEquals(1, lineCount(invoiceB));
        assertEquals(lineA, lineId(invoiceA, 0));
        assertEquals(lineB, lineId(invoiceB, 0));
        assertEquals(originalNumberA, jdbcTemplate.queryForObject(
                "SELECT numero_facture FROM invoices WHERE id = ?", String.class, invoiceA));
    }

    @Test
    @WithMockUser(username = "s194-line-reconcile-admin", roles = "ADMIN")
    void updatePreservesRetainedIdsCreatesIdForNewLineAndRemovesOmittedLine() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String invoiceId = createInvoice("VENTE", null, "S194-LINE-RECONCILE-" + shortId(),
                """
                [{"serviceId":"SVC-LINE-OLD-1","nomProduit":"Conserver","quantite":1,
                  "prixUnitaire":10,"horsStock":true},
                 {"serviceId":"SVC-LINE-OLD-2","nomProduit":"Retirer","quantite":1,
                  "prixUnitaire":20,"horsStock":true}]
                """);
        Long retainedId = lineId(invoiceId, 0);
        Long removedId = lineId(invoiceId, 1);

        mockMvc.perform(put("/api/factures/{id}", invoiceId)
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, "S194-LINE-RECONCILE-UPDATED-" + shortId(),
                                """
                                [{"lineId":%d,"serviceId":"SVC-LINE-OLD-1","nomProduit":"Conserver modifié",
                                  "quantite":2,"prixUnitaire":10,"horsStock":true},
                                 {"serviceId":"SVC-LINE-NEW","nomProduit":"Nouvelle ligne",
                                  "quantite":1,"prixUnitaire":5,"horsStock":true}]
                                """.formatted(retainedId))))
                .andExpect(status().isOk());

        assertEquals(2, lineCount(invoiceId));
        assertEquals(retainedId, lineId(invoiceId, 0));
        Long newLineId = lineId(invoiceId, 1);
        assertNotNull(newLineId);
        assertNotEquals(retainedId, newLineId);
        assertNotEquals(removedId, newLineId);
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_lines WHERE id = ?", Integer.class, removedId));
        assertEquals(2.0, jdbcTemplate.queryForObject(
                "SELECT quantite FROM invoice_lines WHERE id = ?", Double.class, retainedId));
    }

    @Test
    @WithMockUser(username = "s194-line-rollback-admin", roles = "ADMIN")
    void failedPutRollsBackExistingLineUpdateAndOmittedLineDeletion() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String originalNumber = "S194-LINE-ROLLBACK-" + shortId();
        String invoiceId = createInvoice("VENTE", null, originalNumber,
                """
                [{"serviceId":"SVC-LINE-ROLLBACK-1","nomProduit":"Stable","quantite":1,
                  "prixUnitaire":10,"horsStock":true},
                 {"serviceId":"SVC-LINE-ROLLBACK-2","nomProduit":"Supprimée si commit","quantite":1,
                  "prixUnitaire":20,"horsStock":true}]
                """);
        String persistedOriginalNumber = jdbcTemplate.queryForObject(
                "SELECT numero_facture FROM invoices WHERE id = ?", String.class, invoiceId);
        Long retainedId = lineId(invoiceId, 0);
        Long omittedId = lineId(invoiceId, 1);
        jdbcTemplate.update("UPDATE invoice_lines SET cout_unitaire_ht = ?, cout_total_ht = ? WHERE id = ?",
                new BigDecimal("8.5"), new BigDecimal("8.5"), retainedId);
        String trigger = "reject_s194_line_insert_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON invoice_lines "
                + "WHEN NEW.service_code = 'SVC-LINE-ROLLBACK-FAIL' "
                + "BEGIN SELECT RAISE(ABORT, 'simulated line reconciliation failure'); END");
        try {
            mockMvc.perform(put("/api/factures/{id}", invoiceId)
                            .contentType("application/json")
                            .content(invoiceJson("VENTE", null, "S194-LINE-ROLLBACK-UPDATED-" + shortId(),
                                    """
                                    [{"lineId":%d,"serviceId":"SVC-LINE-ROLLBACK-1","nomProduit":"Modified",
                                      "quantite":4,"prixUnitaire":10,"horsStock":true},
                                     {"serviceId":"SVC-LINE-ROLLBACK-FAIL","nomProduit":"Failure",
                                      "quantite":1,"prixUnitaire":1,"horsStock":true}]
                                    """.formatted(retainedId))))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals(persistedOriginalNumber, jdbcTemplate.queryForObject(
                "SELECT numero_facture FROM invoices WHERE id = ?", String.class, invoiceId));
        assertEquals(2, lineCount(invoiceId));
        assertEquals(retainedId, lineId(invoiceId, 0));
        assertEquals(omittedId, lineId(invoiceId, 1));
        assertEquals(1.0, jdbcTemplate.queryForObject(
                "SELECT quantite FROM invoice_lines WHERE id = ?", Double.class, retainedId));
        assertMoneyColumn("cout_unitaire_ht", retainedId, "8.5");
        assertMoneyColumn("cout_total_ht", retainedId, "8.5");
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_lines WHERE service_code = 'SVC-LINE-ROLLBACK-FAIL'",
                Integer.class));
    }

    @Test
    @WithMockUser(username = "s194-customer-invoice-admin", roles = "ADMIN")
    void selectedCrmCustomerIdIsValidatedPersistedAndReturned() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        CustomerJpa customer = new CustomerJpa();
        customer.setCode("CRM-" + shortId());
        customer.setFullName("Client CRM S194");
        customer.setActive(true);
        customer.setCreatedAt(LocalDateTime.now());
        customer.setUpdatedAt(LocalDateTime.now());
        customer = customerRepository.saveAndFlush(customer);

        String number = "S194-CUSTOMER-" + shortId();
        MvcResult result = mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content("""
                                {"typeFacture":"VENTE","numeroFacture":"%s","dateEmission":"%s",
                                 "creationEnAttente":true,
                                 "acheteur":{"nom":"Nom envoyé par le navigateur","customerId":%d},
                                 "lignes":[{"serviceId":"SVC-CUSTOMER-S194","nomProduit":"Service test",
                                   "quantite":1,"prixUnitaire":10,"horsStock":true}]}
                                """.formatted(number, LocalDate.now(), customer.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.acheteur.customerId").value(customer.getId()))
                .andExpect(jsonPath("$.acheteur.nom").value("Client CRM S194"))
                .andReturn();

        String invoiceId = objectMapper.readTree(result.getResponse().getContentAsString()).path("id").asText();
        assertEquals(customer.getId(), jdbcTemplate.queryForObject(
                "SELECT customer_long_id FROM invoices WHERE id = ?", Long.class, invoiceId));

        String invalidNumber = "S194-CUSTOMER-UNKNOWN-" + shortId();
        mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content("""
                                {"typeFacture":"VENTE","numeroFacture":"%s","dateEmission":"%s",
                                 "creationEnAttente":true,"acheteur":{"customerId":999999999},
                                 "lignes":[{"serviceId":"SVC-CUSTOMER-S194","nomProduit":"Service test",
                                   "quantite":1,"prixUnitaire":10,"horsStock":true}]}
                                """.formatted(invalidNumber, LocalDate.now())))
                .andExpect(status().isNotFound());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE numero_facture = ?", Integer.class, invalidNumber));
    }

    @Test
    @WithMockUser(username = "s194-agent-without-session", roles = "AGENT")
    void agentSaleRequiresSessionUnlessCreatedAsPending() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String line = """
                [{"serviceId":"SVC-S194-SESSION","nomProduit":"Service de test",
                  "quantite":1,"prixUnitaire":10,"horsStock":true}]
                """;
        String immediateNumber = "S194-AGENT-NO-SESSION-" + shortId();

        mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content(invoiceJson("VENTE", null, immediateNumber, line, false)))
                .andExpect(status().isConflict());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE numero_facture = ?", Integer.class, immediateNumber));

        String pendingNumber = "S194-AGENT-PENDING-" + shortId();
        String pendingId = createInvoice("VENTE", null, pendingNumber, line);
        assertInvoiceRow(pendingId, "VENTE");
        assertEquals("EN_ATTENTE", jdbcTemplate.queryForObject(
                "SELECT statut FROM invoices WHERE id = ?", String.class, pendingId));
    }

    @Test
    @WithMockUser(username = "s194-validation-admin", roles = "ADMIN")
    void saleValidationPersistsStateWithoutStockExitAndRepeatedValidationHasNoEffects() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-VALIDATE-SALE", "S194-SALE-AREA", 21.0);
        String invoiceId = createInvoice("VENTE", null, "S194-VAL-SALE-" + shortId(),
                stockLine(productId, "S194-SALE-AREA", 3));

        assertEquals("EN_ATTENTE", invoiceStatus(invoiceId));
        assertEquals(21.0, stockQuantity(productId, "S194-SALE-AREA"));
        assertEquals(0, movementCount(productId));

        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("VALIDEE"));
        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(21.0, stockQuantity(productId, "S194-SALE-AREA"));
        assertEquals(0, movementCount(productId));
        assertEquals(false, jdbcTemplate.queryForObject(
                "SELECT stock_exit_processed FROM invoices WHERE id = ?", Boolean.class, invoiceId));

        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("VALIDEE"));
        assertEquals(21.0, stockQuantity(productId, "S194-SALE-AREA"));
        assertEquals(0, movementCount(productId));
    }

    @Test
    @WithMockUser(username = "s194-validation-agent", roles = "AGENT")
    void agentSaleValidationRequiresItsOpenSessionAndThenDoesNotMoveStock() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-VALIDATE-AGENT-SALE", "S194-AGENT-SALE-AREA", 12.0);
        String invoiceId = createInvoice("VENTE", null, "S194-VAL-AGENT-" + shortId(),
                stockLine(productId, "S194-AGENT-SALE-AREA", 2));

        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isConflict());
        assertEquals("EN_ATTENTE", invoiceStatus(invoiceId));
        assertEquals(12.0, stockQuantity(productId, "S194-AGENT-SALE-AREA"));
        assertEquals(0, movementCount(productId));

        String sessionId = openAgentSession("s194-validation-agent");
        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("VALIDEE"));

        assertEquals(sessionId, jdbcTemplate.queryForObject(
                "SELECT session_id FROM invoices WHERE id = ?", String.class, invoiceId));
        assertEquals(12.0, stockQuantity(productId, "S194-AGENT-SALE-AREA"));
        assertEquals(0, movementCount(productId));
    }

    @Test
    @WithMockUser(username = "s194-validation-agent-purchase", roles = "AGENT")
    void purchaseValidationKeepsExistingStockEntryBehaviorWithoutAgentSessionAndRollsBackWithInvoiceFailure()
            throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-VALIDATE-PURCHASE", "S194-PURCHASE-AREA", 8.0);
        String supplierId = createSupplier();
        String invoiceId = createInvoice("ACHAT", supplierId, "S194-VAL-ACH-" + shortId(),
                stockLine(productId, "S194-PURCHASE-AREA", 4));

        assertEquals("EN_ATTENTE", invoiceStatus(invoiceId));
        assertEquals(8.0, stockQuantity(productId, "S194-PURCHASE-AREA"));
        assertEquals(0, movementCount(productId));

        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("VALIDEE"));
        assertEquals(12.0, stockQuantity(productId, "S194-PURCHASE-AREA"));
        assertEquals(1, movementCount(productId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'ENTRY'",
                Integer.class, productId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));

        mockMvc.perform(patch("/api/factures/{id}/validation", invoiceId))
                .andExpect(status().isOk());
        assertEquals(12.0, stockQuantity(productId, "S194-PURCHASE-AREA"));
        assertEquals(1, movementCount(productId));

        String rollbackProduct = seedStock("S194-VALIDATE-ROLLBACK", "S194-ROLLBACK-AREA", 6.0);
        String rollbackId = createInvoice("ACHAT", supplierId, "S194-VAL-ROLLBACK-" + shortId(),
                stockLine(rollbackProduct, "S194-ROLLBACK-AREA", 5));
        String trigger = "reject_s194_invoice_validation_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE ON invoices WHEN OLD.id = '"
                + rollbackId + "' BEGIN SELECT RAISE(ABORT, 'simulated validation persistence failure'); END");
        try {
            mockMvc.perform(patch("/api/factures/{id}/validation", rollbackId))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("EN_ATTENTE", invoiceStatus(rollbackId));
        assertEquals(6.0, stockQuantity(rollbackProduct, "S194-ROLLBACK-AREA"));
        assertEquals(0, movementCount(rollbackProduct));
    }

    @Test
    @WithMockUser(username = "s194-cancel-agent", roles = "AGENT")
    void agentCanCancelOwnPendingSaleWithoutSessionOrStockEffect() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-CANCEL-AGENT", "S194-CANCEL-AGENT-AREA", 14.0);
        String invoiceId = createInvoice("VENTE", null, "S194-CANCEL-AGENT-" + shortId(),
                stockLine(productId, "S194-CANCEL-AGENT-AREA", 4));

        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json")
                        .content("{\"motif\":\"Erreur de saisie\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("ANNULEE"));

        assertEquals("ANNULEE", invoiceStatus(invoiceId));
        assertEquals(14.0, stockQuantity(productId, "S194-CANCEL-AGENT-AREA"));
        assertEquals(0, movementCount(productId));
    }

    @Test
    @WithMockUser(username = "s194-cancel-admin", roles = "ADMIN")
    void paidSaleCancellationRestoresStockButLeavesRefundAsASeparateOperation() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-CANCEL-SALE", "S194-CANCEL-SALE-AREA", 20.0);
        String invoiceId = createInvoice("VENTE", null, "S194-CANCEL-SALE-" + shortId(),
                stockLine(productId, "S194-CANCEL-SALE-AREA", 3), false);

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(20.0, stockQuantity(productId, "S194-CANCEL-SALE-AREA"));
        assertEquals(0, movementCount(productId));

        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":30}"))
                .andExpect(status().isOk());
        assertEquals(17.0, stockQuantity(productId, "S194-CANCEL-SALE-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));

        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json")
                        .content("{\"motif\":\"Client a changé d'avis\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("ANNULEE"))
                .andExpect(jsonPath("$.totalPaid").value(30));

        assertEquals("ANNULEE", invoiceStatus(invoiceId));
        assertEquals(20.0, stockQuantity(productId, "S194-CANCEL-SALE-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'ENTRY'",
                Integer.class, productId));
        var saleMovementIds = movementIds(productId);
        assertEquals(2, saleMovementIds.size());
        assertNotNull(saleMovementIds.get(0));
        assertNotNull(saleMovementIds.get(1));
        assertNotEquals(saleMovementIds.get(0), saleMovementIds.get(1));
        assertEquals(0, readInvoice(invoiceId).path("totalRefunded").decimalValue().compareTo(BigDecimal.ZERO));

        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId))
                .andExpect(status().isConflict());
        assertEquals(20.0, stockQuantity(productId, "S194-CANCEL-SALE-AREA"));
        assertEquals(2, movementCount(productId));

        String rollbackProduct = seedStock("S194-CANCEL-SALE-ROLLBACK", "S194-CANCEL-SALE-ROLLBACK-AREA", 11.0);
        String rollbackInvoice = createInvoice("VENTE", null, "S194-CANCEL-SALE-ROLLBACK-" + shortId(),
                stockLine(rollbackProduct, "S194-CANCEL-SALE-ROLLBACK-AREA", 3), false);
        mockMvc.perform(patch("/api/factures/{id}/paiement", rollbackInvoice)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":30}"))
                .andExpect(status().isOk());
        assertEquals("PAYEE", invoiceStatus(rollbackInvoice));
        assertEquals(8.0, stockQuantity(rollbackProduct, "S194-CANCEL-SALE-ROLLBACK-AREA"));
        String trigger = "reject_s194_sale_cancel_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE ON invoices WHEN OLD.id = '"
                + rollbackInvoice + "' BEGIN SELECT RAISE(ABORT, 'simulated sale cancellation persistence failure'); END");
        try {
            mockMvc.perform(patch("/api/factures/{id}/annulation", rollbackInvoice)
                            .contentType("application/json")
                            .content("{\"motif\":\"Echec transaction vente\"}"))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }
        assertEquals("PAYEE", invoiceStatus(rollbackInvoice));
        assertEquals(8.0, stockQuantity(rollbackProduct, "S194-CANCEL-SALE-ROLLBACK-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, rollbackProduct));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'ENTRY'",
                Integer.class, rollbackProduct));
    }

    @Test
    @WithMockUser(username = "s194-cancel-purchase-admin", roles = "ADMIN")
    void purchaseCancellationExitsReceivedStockAndRollsBackTheRealStockWriteOnInvoiceFailure()
            throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String supplierId = createSupplier();
        String productId = seedStock("S194-CANCEL-PURCHASE", "S194-CANCEL-PURCHASE-AREA", 6.0);
        String invoiceId = createInvoice("ACHAT", supplierId, "S194-CANCEL-PURCHASE-" + shortId(),
                stockLine(productId, "S194-CANCEL-PURCHASE-AREA", 5), false);

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(11.0, stockQuantity(productId, "S194-CANCEL-PURCHASE-AREA"));
        assertEquals(1, movementCount(productId));

        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json")
                        .content("{\"motif\":\"Achat annulé\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("ANNULEE"));
        assertEquals(6.0, stockQuantity(productId, "S194-CANCEL-PURCHASE-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'ENTRY'",
                Integer.class, productId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        var purchaseMovementIds = movementIds(productId);
        assertEquals(2, purchaseMovementIds.size());
        assertNotEquals(purchaseMovementIds.get(0), purchaseMovementIds.get(1));

        String rollbackProduct = seedStock("S194-CANCEL-ROLLBACK", "S194-CANCEL-ROLLBACK-AREA", 9.0);
        String rollbackInvoice = createInvoice("ACHAT", supplierId, "S194-CANCEL-ROLLBACK-" + shortId(),
                stockLine(rollbackProduct, "S194-CANCEL-ROLLBACK-AREA", 4), false);
        assertEquals(13.0, stockQuantity(rollbackProduct, "S194-CANCEL-ROLLBACK-AREA"));
        String trigger = "reject_s194_invoice_cancel_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE ON invoices WHEN OLD.id = '"
                + rollbackInvoice + "' BEGIN SELECT RAISE(ABORT, 'simulated cancellation persistence failure'); END");
        try {
            mockMvc.perform(patch("/api/factures/{id}/annulation", rollbackInvoice)
                            .contentType("application/json")
                            .content("{\"motif\":\"Echec transaction\"}"))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("VALIDEE", invoiceStatus(rollbackInvoice));
        assertEquals(13.0, stockQuantity(rollbackProduct, "S194-CANCEL-ROLLBACK-AREA"));
        assertEquals(1, movementCount(rollbackProduct));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, rollbackProduct));
    }

    @Test
    @WithMockUser(username = "s194-payment-admin", roles = "ADMIN")
    void simplePaymentPersistsLedgerStockAndIdempotencyExactlyOnceInSQLite() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-PAYMENT", "S194-PAYMENT-AREA", 12.0);
        String invoiceId = createInvoice("VENTE", null, "S194-PAYMENT-" + shortId(),
                stockLine(productId, "S194-PAYMENT-AREA", 3), false);
        String firstKey = "s194-pay-" + shortId();

        MvcResult firstResult = mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1,\"idempotencyKey\":\""
                                + firstKey + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"))
                .andExpect(jsonPath("$.lignes.length()").value(1))
                .andExpect(jsonPath("$.lignes[0].produitId").value(productId))
                .andReturn();
        JsonNode firstPayment = objectMapper.readTree(firstResult.getResponse().getContentAsString());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE invoice_id = ? AND idempotency_key = ? "
                        + "AND status = 'PROCESSED'", Integer.class, invoiceId, firstKey));
        assertEquals("PARTIELLEMENT_PAYEE", invoiceStatus(invoiceId));
        mockMvc.perform(get("/api/factures/{id}", invoiceId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"))
                .andExpect(jsonPath("$.lignes.length()").value(1))
                .andExpect(jsonPath("$.lignes[0].produitId").value(productId))
                .andExpect(jsonPath("$.historiquePaiements.length()").value(1));
        assertEquals(9.0, stockQuantity(productId, "S194-PAYMENT-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));

        String overpayment = objectMapper.writeValueAsString(java.util.Map.of(
                "modePaiement", "ESPECES",
                "montant", firstPayment.path("resteAPayer").decimalValue().add(BigDecimal.ONE),
                "idempotencyKey", "s194-overpay-" + shortId()));
        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json").content(overpayment))
                .andExpect(status().isConflict());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));

        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1,\"idempotencyKey\":\""
                                + firstKey + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(9.0, stockQuantity(productId, "S194-PAYMENT-AREA"));

        String secondKey = "s194-pay-" + shortId();
        BigDecimal remaining = firstPayment.path("resteAPayer").decimalValue();
        String secondPayment = objectMapper.writeValueAsString(java.util.Map.of(
                "modePaiement", "ESPECES", "montant", remaining, "idempotencyKey", secondKey));
        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json").content(secondPayment))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PAYEE"));

        assertEquals("PAYEE", invoiceStatus(invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE invoice_id = ? AND status = 'PROCESSED'",
                Integer.class, invoiceId));
        assertEquals(9.0, stockQuantity(productId, "S194-PAYMENT-AREA"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
    }

    @Test
    @WithMockUser(username = "s194-payment-rollback-admin", roles = "ADMIN")
    void simplePaymentRollsBackLedgerIdempotencyAndRealStockWhenInvoiceWriteFails() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-PAYMENT-ROLLBACK", "S194-PAYMENT-ROLLBACK-AREA", 8.0);
        String invoiceId = createInvoice("VENTE", null, "S194-PAYMENT-ROLLBACK-" + shortId(),
                stockLine(productId, "S194-PAYMENT-ROLLBACK-AREA", 2), false);
        String key = "s194-pay-fail-" + shortId();
        String trigger = "reject_s194_payment_invoice_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE ON invoices WHEN OLD.id = '"
                + invoiceId + "' BEGIN SELECT RAISE(ABORT, 'simulated payment invoice persistence failure'); END");
        try {
            mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                            .contentType("application/json")
                            .content("{\"modePaiement\":\"ESPECES\",\"montant\":1,\"idempotencyKey\":\""
                                    + key + "\"}"))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key = ?", Integer.class, key));
        assertEquals(8.0, stockQuantity(productId, "S194-PAYMENT-ROLLBACK-AREA"));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, productId));

        String depletedProduct = seedStock("S194-PAYMENT-STOCK-FAIL", "S194-PAYMENT-STOCK-FAIL-AREA", 8.0);
        String depletedInvoice = createInvoice("VENTE", null, "S194-PAYMENT-STOCK-FAIL-" + shortId(),
                stockLine(depletedProduct, "S194-PAYMENT-STOCK-FAIL-AREA", 2), false);
        jdbcTemplate.update("UPDATE stock_balances SET current_quantity = 1 WHERE product_id = ?", depletedProduct);
        String stockFailureKey = "s194-pay-stock-fail-" + shortId();

        mockMvc.perform(patch("/api/factures/{id}/paiement", depletedInvoice)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1,\"idempotencyKey\":\""
                                + stockFailureKey + "\"}"))
                .andExpect(status().isBadRequest());

        assertEquals("VALIDEE", invoiceStatus(depletedInvoice));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, depletedInvoice));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, depletedInvoice));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key = ?",
                Integer.class, stockFailureKey));
        assertEquals(1.0, stockQuantity(depletedProduct, "S194-PAYMENT-STOCK-FAIL-AREA"));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, depletedProduct));
    }

    @Test
    @WithMockUser(username = "s194-batch-admin", roles = "ADMIN")
    void batchPaymentPersistsEachEntryAndReplaysByPerPaymentKeyExactlyOnce() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-BATCH-PAYMENT", "S194-BATCH-PAYMENT-AREA", 12.0);
        String invoiceId = createInvoice("VENTE", null, "S194-BATCH-PAYMENT-" + shortId(),
                stockLine(productId, "S194-BATCH-PAYMENT-AREA", 3), false);
        String cashKey = "s194-batch-cash-" + shortId();
        String cardKey = "s194-batch-card-" + shortId();
        String firstBatch = """
                {"paiements":[
                  {"modePaiement":"ESPECES","montant":4,"idempotencyKey":"%s"},
                  {"modePaiement":"CARTE_BANCAIRE","montant":6,"idempotencyKey":"%s"}
                ]}
                """.formatted(cashKey, cardKey);

        mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                        .contentType("application/json").content(firstBatch))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"))
                .andExpect(jsonPath("$.montantPaye").value(10.0));

        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(10.0, jdbcTemplate.queryForObject(
                "SELECT SUM(amount) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Double.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE invoice_id = ? AND status = 'PROCESSED'",
                Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        assertEquals(9.0, stockQuantity(productId, "S194-BATCH-PAYMENT-AREA"));

        mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                        .contentType("application/json").content(firstBatch))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(9.0, stockQuantity(productId, "S194-BATCH-PAYMENT-AREA"));

        String completingKey = "s194-batch-complete-" + shortId();
        String partialReplay = """
                {"paiements":[
                  {"modePaiement":"ESPECES","montant":4,"idempotencyKey":"%s"},
                  {"modePaiement":"ESPECES","montant":20,"idempotencyKey":"%s"}
                ]}
                """.formatted(cashKey, completingKey);
        mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                        .contentType("application/json").content(partialReplay))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PAYEE"));

        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE invoice_id = ? AND status = 'PROCESSED'",
                Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        assertEquals(9.0, stockQuantity(productId, "S194-BATCH-PAYMENT-AREA"));
    }

    @Test
    @WithMockUser(username = "s194-batch-rollback-admin", roles = "ADMIN")
    void batchPaymentRollsBackAllLedgerKeysInvoiceAndRealStockWhenAnEntryFails() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-BATCH-ROLLBACK", "S194-BATCH-ROLLBACK-AREA", 8.0);
        String invoiceId = createInvoice("VENTE", null, "S194-BATCH-ROLLBACK-" + shortId(),
                stockLine(productId, "S194-BATCH-ROLLBACK-AREA", 2), false);
        String firstKey = "s194-batch-rollback-first-" + shortId();
        String secondKey = "s194-batch-rollback-second-" + shortId();
        String thirdKey = "s194-batch-rollback-third-" + shortId();
        String fourthKey = "s194-batch-rollback-fourth-" + shortId();
        String trigger = "reject_s194_batch_ledger_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON payment_ledger "
                + "WHEN NEW.invoice_id = '" + invoiceId + "' AND NEW.method = 'CHEQUE' "
                + "BEGIN SELECT RAISE(ABORT, 'simulated intermediate batch entry failure'); END");
        String request = """
                {"paiements":[
                  {"modePaiement":"ESPECES","montant":2.5,"idempotencyKey":"%s"},
                  {"modePaiement":"CARTE_BANCAIRE","montant":2.5,"idempotencyKey":"%s"},
                  {"modePaiement":"CHEQUE","montant":2.5,"reference":"CHK-1","idempotencyKey":"%s"},
                  {"modePaiement":"VIREMENT","montant":2.5,"reference":"TRF-1","idempotencyKey":"%s"}
                ]}
                """.formatted(firstKey, secondKey, thirdKey, fourthKey);
        try {
            mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                            .contentType("application/json").content(request))
                    .andExpect(status().is5xxServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key IN (?, ?, ?, ?)",
                Integer.class, firstKey, secondKey, thirdKey, fourthKey));
        assertEquals(0, movementCount(productId));
        assertEquals(8.0, stockQuantity(productId, "S194-BATCH-ROLLBACK-AREA"));

        mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                        .contentType("application/json").content(request))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"));
        assertEquals(4, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(4, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(4, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key IN (?, ?, ?, ?) "
                        + "AND status = 'PROCESSED'",
                Integer.class, firstKey, secondKey, thirdKey, fourthKey));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));
        assertEquals(6.0, stockQuantity(productId, "S194-BATCH-ROLLBACK-AREA"));
    }

    @Test
    @WithMockUser(username = "s194-batch-last-failure-admin", roles = "ADMIN")
    void batchPaymentRollsBackWhenTheLastLedgerEntryFailsAfterEarlierEntriesAndStock() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-BATCH-LAST-FAIL", "S194-BATCH-LAST-FAIL-AREA", 8.0);
        String invoiceId = createInvoice("VENTE", null, "S194-BATCH-LAST-FAIL-" + shortId(),
                stockLine(productId, "S194-BATCH-LAST-FAIL-AREA", 2), false);
        String[] keys = {
                "s194-batch-last-1-" + shortId(), "s194-batch-last-2-" + shortId(),
                "s194-batch-last-3-" + shortId(), "s194-batch-last-4-" + shortId()
        };
        String trigger = "reject_s194_batch_last_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE INSERT ON payment_ledger "
                + "WHEN NEW.invoice_id = '" + invoiceId + "' AND NEW.method = 'VIREMENT' "
                + "BEGIN SELECT RAISE(ABORT, 'simulated final batch entry failure'); END");
        String request = """
                {"paiements":[
                  {"modePaiement":"ESPECES","montant":2.5,"idempotencyKey":"%s"},
                  {"modePaiement":"CARTE_BANCAIRE","montant":2.5,"idempotencyKey":"%s"},
                  {"modePaiement":"ESPECES","montant":2.5,"idempotencyKey":"%s"},
                  {"modePaiement":"VIREMENT","montant":2.5,"reference":"TRF-LAST","idempotencyKey":"%s"}
                ]}
                """.formatted(keys[0], keys[1], keys[2], keys[3]);
        try {
            mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                            .contentType("application/json").content(request))
                    .andExpect(status().is5xxServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key IN (?, ?, ?, ?)",
                Integer.class, (Object[]) keys));
        assertEquals(0, movementCount(productId));
        assertEquals(8.0, stockQuantity(productId, "S194-BATCH-LAST-FAIL-AREA"));
    }

    @Test
    @WithMockUser(username = "s194-batch-agent", roles = "AGENT")
    void agentBatchPaymentRequiresItsOpenInvoiceSessionAndAggregatesSessionPaymentOnce() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String agentId = "s194-batch-agent";
        String sessionId = openAgentSession(agentId);
        String allowedProduct = seedStock("S194-BATCH-AGENT-OK", "S194-BATCH-AGENT-OK-AREA", 8.0);
        String allowedInvoice = createInvoice("VENTE", null, "S194-BATCH-AGENT-OK-" + shortId(),
                stockLine(allowedProduct, "S194-BATCH-AGENT-OK-AREA", 1), false);
        String deniedProduct = seedStock("S194-BATCH-AGENT-CLOSED", "S194-BATCH-AGENT-CLOSED-AREA", 8.0);
        String deniedInvoice = createInvoice("VENTE", null, "S194-BATCH-AGENT-CLOSED-" + shortId(),
                stockLine(deniedProduct, "S194-BATCH-AGENT-CLOSED-AREA", 1), false);
        String allowedKey = "s194-batch-agent-ok-" + shortId();

        mockMvc.perform(post("/api/factures/{id}/paiements/batch", allowedInvoice)
                        .contentType("application/json")
                        .content("{\"paiements\":[{\"modePaiement\":\"ESPECES\",\"montant\":5,"
                                + "\"idempotencyKey\":\"" + allowedKey + "\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT payment_count FROM agent_daily_sessions WHERE id = ?", Integer.class, sessionId));
        assertEquals(5.0, jdbcTemplate.queryForObject(
                "SELECT total_revenue FROM agent_daily_sessions WHERE id = ?", Double.class, sessionId));

        var session = agentDailySessionRepository.findById(sessionId).orElseThrow();
        session.setStatus(SessionStatus.CLOSED);
        session.setClosedAt(LocalDateTime.now());
        agentDailySessionRepository.saveAndFlush(session);
        String closedSessionKey = "s194-batch-agent-closed-" + shortId();
        mockMvc.perform(post("/api/factures/{id}/paiements/batch", deniedInvoice)
                        .contentType("application/json")
                        .content("{\"paiements\":[{\"modePaiement\":\"ESPECES\",\"montant\":5,"
                                + "\"idempotencyKey\":\"" + closedSessionKey + "\"}]}"))
                .andExpect(status().isConflict());
        assertEquals("VALIDEE", invoiceStatus(deniedInvoice));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, deniedInvoice));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key = ?", Integer.class, closedSessionKey));
        assertEquals(8.0, stockQuantity(deniedProduct, "S194-BATCH-AGENT-CLOSED-AREA"));
        assertEquals(0, movementCount(deniedProduct));
    }

    @Test
    @WithMockUser(username = "s194-batch-stock-fail-admin", roles = "ADMIN")
    void batchPaymentWithInsufficientStockLeavesInvoiceLedgerKeysAndStockUnchanged() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-BATCH-STOCK-FAIL", "S194-BATCH-STOCK-FAIL-AREA", 8.0);
        String invoiceId = createInvoice("VENTE", null, "S194-BATCH-STOCK-FAIL-" + shortId(),
                stockLine(productId, "S194-BATCH-STOCK-FAIL-AREA", 2), false);
        jdbcTemplate.update("UPDATE stock_balances SET current_quantity = 1 WHERE product_id = ?", productId);
        String firstKey = "s194-batch-stock-fail-first-" + shortId();
        String secondKey = "s194-batch-stock-fail-second-" + shortId();
        String request = """
                {"paiements":[
                  {"modePaiement":"ESPECES","montant":5,"idempotencyKey":"%s"},
                  {"modePaiement":"CARTE_BANCAIRE","montant":5,"idempotencyKey":"%s"}
                ]}
                """.formatted(firstKey, secondKey);

        mockMvc.perform(post("/api/factures/{id}/paiements/batch", invoiceId)
                        .contentType("application/json").content(request))
                .andExpect(status().isBadRequest());

        assertEquals("VALIDEE", invoiceStatus(invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key IN (?, ?)",
                Integer.class, firstKey, secondKey));
        assertEquals(0, movementCount(productId));
        assertEquals(1.0, stockQuantity(productId, "S194-BATCH-STOCK-FAIL-AREA"));
    }

    @Test
    @WithMockUser(username = "s194-refund-admin", roles = "ADMIN")
    void refundIsFinancialOnlySupportsPartialAndFullAmountsAndKeepsPaymentHistory() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String productId = seedStock("S194-REFUND", "S194-REFUND-AREA", 20.0);
        String invoiceId = createInvoice("VENTE", null, "S194-REFUND-" + shortId(),
                stockLine(productId, "S194-REFUND-AREA", 2), false);

        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PARTIELLEMENT_PAYEE"));
        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"CARTE_BANCAIRE\",\"montant\":15}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("PAYEE"));

        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'EXIT'",
                Integer.class, productId));

        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1}"))
                .andExpect(status().isConflict());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Integer.class, invoiceId));

        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json").content("{\"motif\":\"Refund contract test\"}"))
                .andExpect(status().isOk());
        int movementCountBeforeRefund = movementCount(productId);
        double stockBeforeRefund = stockQuantity(productId, "S194-REFUND-AREA");
        assertEquals(20.0, stockBeforeRefund);

        String firstKey = "s194-refund-partial-" + shortId();
        String firstRequest = "{\"modePaiement\":\"ESPECES\",\"montant\":6,"
                + "\"idempotencyKey\":\"" + firstKey + "\",\"reference\":\"RF-1\"}";
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json").content(firstRequest))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRefunded").value(6))
                .andExpect(jsonPath("$.remainingToRefund").value(14));
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json").content(firstRequest))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRefunded").value(6));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Integer.class, invoiceId));

        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":15}"))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":8,"
                                + "\"idempotencyKey\":\"s194-refund-middle-" + shortId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRefunded").value(14))
                .andExpect(jsonPath("$.remainingToRefund").value(6));
        String finalKey = "s194-refund-final-" + shortId();
        String finalRequest = "{\"modePaiement\":\"ESPECES\",\"montant\":6,"
                + "\"idempotencyKey\":\"" + finalKey + "\"}";
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json").content(finalRequest))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRefunded").value(20))
                .andExpect(jsonPath("$.remainingToRefund").value(0));
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json").content(finalRequest))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRefunded").value(20));

        assertEquals("ANNULEE", invoiceStatus(invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Integer.class, invoiceId));
        assertEquals(-20.0, jdbcTemplate.queryForObject(
                "SELECT SUM(amount) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Double.class, invoiceId));
        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE invoice_id = ? AND status = 'PROCESSED'",
                Integer.class, invoiceId));
        JsonNode readback = readInvoice(invoiceId);
        assertEquals(0, readback.path("totalPaid").decimalValue().compareTo(new BigDecimal("20")));
        assertEquals(0, readback.path("totalRefunded").decimalValue().compareTo(new BigDecimal("20")));
        assertEquals(0, readback.path("remainingToRefund").decimalValue().compareTo(BigDecimal.ZERO));
        assertEquals(movementCountBeforeRefund, movementCount(productId));
        assertEquals(stockBeforeRefund, stockQuantity(productId, "S194-REFUND-AREA"));
        assertEquals(2, movementCount(productId));
    }

    @Test
    @WithMockUser(username = "s194-refund-rollback-admin", roles = "ADMIN")
    void refundLedgerAndIdempotencyRollbackWhenInvoicePersistenceFails() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String invoiceId = createInvoice("VENTE", null, "S194-REFUND-ROLLBACK-" + shortId(),
                "[{\"serviceId\":\"SVC-REFUND-ROLLBACK\",\"nomProduit\":\"Service\","
                        + "\"quantite\":1,\"prixUnitaire\":10,\"horsStock\":true}]", false);
        mockMvc.perform(patch("/api/factures/{id}/paiement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":10}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json").content("{\"motif\":\"Refund rollback test\"}"))
                .andExpect(status().isOk());

        int movementsBeforeRefund = stockMovementCount();
        String key = "s194-refund-rollback-" + shortId();
        String trigger = "reject_s194_refund_invoice_" + shortId().replace('-', '_');
        jdbcTemplate.execute("CREATE TRIGGER " + trigger + " BEFORE UPDATE ON payment_requests WHEN OLD.idempotency_key = '"
                + key + "' BEGIN SELECT RAISE(ABORT, 'simulated refund idempotency persistence failure'); END");
        try {
            mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                            .contentType("application/json")
                            .content("{\"modePaiement\":\"ESPECES\",\"montant\":10,"
                                    + "\"idempotencyKey\":\"" + key + "\"}"))
                    .andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS " + trigger);
        }

        assertEquals("ANNULEE", invoiceStatus(invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_payments WHERE invoice_id = ?", Integer.class, invoiceId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type IS NULL",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Integer.class, invoiceId));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_requests WHERE idempotency_key = ?", Integer.class, key));
        assertEquals(movementsBeforeRefund, stockMovementCount());
        JsonNode readback = readInvoice(invoiceId);
        assertEquals(0, readback.path("totalPaid").decimalValue().compareTo(new BigDecimal("10")));
        assertEquals(0, readback.path("totalRefunded").decimalValue().compareTo(BigDecimal.ZERO));
        assertEquals(0, readback.path("remainingToRefund").decimalValue().compareTo(new BigDecimal("10")));
    }

    @Test
    @WithMockUser(username = "s194-refund-no-payment-admin", roles = "ADMIN")
    void refundRequiresCanceledInvoiceAndExistingPaidAmount() throws Exception {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        String invoiceId = createInvoice("VENTE", null, "S194-REFUND-NO-PAYMENT-" + shortId(),
                "[{\"serviceId\":\"SVC-REFUND-NO-PAYMENT\",\"nomProduit\":\"Service\","
                        + "\"quantite\":1,\"prixUnitaire\":10,\"horsStock\":true}]");
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1}"))
                .andExpect(status().isConflict());
        mockMvc.perform(patch("/api/factures/{id}/annulation", invoiceId)
                        .contentType("application/json").content("{\"motif\":\"No payment\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":1}"))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":null}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":0}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/factures/{id}/remboursement", invoiceId)
                        .contentType("application/json")
                        .content("{\"modePaiement\":\"ESPECES\",\"montant\":-1}"))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM payment_ledger WHERE invoice_id = ? AND operation_type = 'REFUND'",
                Integer.class, invoiceId));
    }

    private String createInvoice(String type, String supplierId, String number, String linesJson) throws Exception {
        return createInvoice(type, supplierId, number, linesJson, true);
    }

    private String createInvoice(String type, String supplierId, String number, String linesJson, boolean pending)
            throws Exception {
        MvcResult result = mockMvc.perform(post("/api/factures")
                        .contentType("application/json")
                        .content(invoiceJson(type, supplierId, number, linesJson, pending)))
                .andExpect(status().isCreated())
                .andReturn();
        String id = objectMapper.readTree(result.getResponse().getContentAsString()).path("id").asText();
        assertFalse(id.isBlank());
        return id;
    }

    private String invoiceJson(String type, String supplierId, String number, String linesJson) {
        return invoiceJson(type, supplierId, number, linesJson, true);
    }

    private String invoiceJson(String type, String supplierId, String number, String linesJson, boolean pending) {
        String supplier = supplierId == null ? "" : "\"fournisseurId\":\"" + supplierId + "\",";
        return """
                {"typeFacture":"%s","numeroFacture":"%s",%s"dateEmission":"%s",
                 "creationEnAttente":%s,"lignes":%s}
                """.formatted(type, number, supplier, LocalDate.now(), pending, linesJson);
    }

    private String createSupplier() {
        SupplierId supplierId = SupplierId.generate();
        Supplier supplier = new Supplier(supplierId, "Supplier S194", "S194-" + shortId());
        supplierRepository.save(supplier);
        return supplierId.toString();
    }

    private void assertInvoiceRow(String id, String type) {
        assertNotNull(id);
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoices WHERE id = ? AND type = ?", Integer.class, id, type));
    }

    private int lineCount(String invoiceId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM invoice_lines WHERE invoice_id = ?", Integer.class, invoiceId);
    }

    private Long lineId(String invoiceId, int index) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM invoice_lines WHERE invoice_id = ? AND line_index = ?",
                Long.class, invoiceId, index);
    }

    private void assertMoneyColumn(String column, Long lineId, String expected) {
        String actual = jdbcTemplate.queryForObject(
                "SELECT " + column + " FROM invoice_lines WHERE id = ?", String.class, lineId);
        assertNotNull(actual);
        assertEquals(0, new BigDecimal(expected).compareTo(new BigDecimal(actual)));
    }

    private void assertPersistedCostExactly(Long lineId, String expectedUnit, String expectedTotal) {
        BigDecimal expectedUnitAmount = new BigDecimal(expectedUnit);
        BigDecimal expectedTotalAmount = new BigDecimal(expectedTotal);
        long expectedUnitMinor = expectedUnitAmount.movePointRight(3).longValueExact();
        long expectedTotalMinor = expectedTotalAmount.movePointRight(3).longValueExact();
        assertEquals(expectedUnitMinor, jdbcTemplate.queryForObject(
                "SELECT cost_unit_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
        assertEquals(expectedTotalMinor, jdbcTemplate.queryForObject(
                "SELECT cost_total_amount_minor FROM invoice_lines WHERE id = ?", Long.class, lineId));
        assertEquals("integer", jdbcTemplate.queryForObject(
                "SELECT typeof(cost_unit_amount_minor) FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertEquals("integer", jdbcTemplate.queryForObject(
                "SELECT typeof(cost_total_amount_minor) FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertEquals(0, expectedUnitAmount.compareTo(new BigDecimal(jdbcTemplate.queryForObject(
                "SELECT CAST(cost_unit_amount_minor AS TEXT) FROM invoice_lines WHERE id = ?", String.class, lineId))
                .movePointLeft(3)));
        assertEquals(0, expectedTotalAmount.compareTo(new BigDecimal(jdbcTemplate.queryForObject(
                "SELECT CAST(cost_total_amount_minor AS TEXT) FROM invoice_lines WHERE id = ?", String.class, lineId))
                .movePointLeft(3)));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_unitaire_ht FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertNull(jdbcTemplate.queryForObject(
                "SELECT cout_total_ht FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertEquals("TND", jdbcTemplate.queryForObject(
                "SELECT cost_currency_code FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertEquals(3, jdbcTemplate.queryForObject(
                "SELECT cost_currency_scale FROM invoice_lines WHERE id = ?", Integer.class, lineId));
        assertEquals("HT", jdbcTemplate.queryForObject(
                "SELECT cost_price_basis FROM invoice_lines WHERE id = ?", String.class, lineId));
        assertEquals("money-scale-v1", jdbcTemplate.queryForObject(
                "SELECT cost_scale_policy_version FROM invoice_lines WHERE id = ?", String.class, lineId));
        var reloaded = invoiceLineRepository.findById(lineId).orElseThrow();
        assertEquals(0, expectedUnitAmount.compareTo(reloaded.getCoutUnitaireHT()));
        assertEquals(0, expectedTotalAmount.compareTo(reloaded.getCoutTotalHT()));
        assertEquals(3, reloaded.getCoutUnitaireHT().scale());
        assertEquals(3, reloaded.getCoutTotalHT().scale());
        assertEquals("TND", reloaded.getExactCostSnapshot().unitCost().currency().code());
        assertEquals(3, reloaded.getExactCostSnapshot().unitCost().amount().scale());
        assertEquals("HT", reloaded.getExactCostSnapshot().unitCost().priceBasis().name());
        assertEquals("money-scale-v1", reloaded.getExactCostSnapshot().scalePolicyVersion());
    }

    private void configurePurchaseMoneyV2(String productId, String amount) {
        moneyV2ProductPricingUseCase.execute(new MoneyV2ProductPricingCommand(
                new ProductId(productId),
                PriceMutation.set(new Money(new BigDecimal(amount), new Currency("TND"), PriceBasis.HT)),
                PriceMutation.keep()));
    }

    private double linePrice(String invoiceId, int index) {
        return jdbcTemplate.queryForObject(
                "SELECT prix_unitaire FROM invoice_lines WHERE invoice_id = ? AND line_index = ?",
                Double.class, invoiceId, index);
    }

    private double invoiceTotal(String invoiceId) {
        return jdbcTemplate.queryForObject(
                "SELECT montant_ttc FROM invoices WHERE id = ?", Double.class, invoiceId);
    }

    private JsonNode readInvoice(String invoiceId) throws Exception {
        MvcResult result = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/factures/{id}", invoiceId))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private String shortId() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private String seedStock(String name, String locationCode, double quantity) {
        LocalDateTime now = LocalDateTime.now();
        ProductJpa product = new ProductJpa();
        product.setId(name + "-" + shortId());
        product.setNom(name);
        product.setBaseUnit("PIECE");
        product.setActif(true);
        product.setDateCreation(now);
        product.setDateModification(now);
        productRepository.saveAndFlush(product);

        StockLocationJpa location = new StockLocationJpa();
        location.setId(locationCode);
        location.setCode(locationCode);
        location.setLabel(locationCode);
        location.setType(LocationType.STORE);
        location.setKind(LocationKind.STORAGE_AREA);
        location.setActive(true);
        location.setCreatedAt(now);
        location.setUpdatedAt(now);
        stockLocationRepository.saveAndFlush(location);

        StockBalanceJpa balance = new StockBalanceJpa();
        balance.setProduct(product);
        balance.setLocation(location);
        balance.setBaseUnit("piece");
        balance.setCurrentQuantity(quantity);
        balance.setCreatedAt(now);
        balance.setUpdatedAt(now);
        stockBalanceRepository.saveAndFlush(balance);
        return product.getId();
    }

    private String stockLine(String productId, String locationCode, int quantity) {
        return """
                [{"produitId":"%s","nomProduit":"Produit stock S19.4","quantite":%d,
                  "unite":"PIECE","localisation":"%s","prixUnitaire":10}]
                """.formatted(productId, quantity, locationCode);
    }

    private int movementCount(String productId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", Integer.class, productId);
    }

    private int stockMovementCount() {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM stock_movements", Integer.class);
    }

    private java.util.List<String> movementIds(String productId) {
        return jdbcTemplate.queryForList(
                "SELECT id FROM stock_movements WHERE product_id = ? ORDER BY timestamp, id",
                String.class, productId);
    }

    private double stockQuantity(String productId, String locationCode) {
        return jdbcTemplate.queryForObject(
                "SELECT current_quantity FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id "
                        + "WHERE b.product_id = ? AND l.code = ?",
                Double.class, productId, locationCode);
    }

    private String invoiceStatus(String invoiceId) {
        return jdbcTemplate.queryForObject(
                "SELECT statut FROM invoices WHERE id = ?", String.class, invoiceId);
    }

    private String openAgentSession(String agentId) {
        LocalDateTime now = LocalDateTime.now();
        AgentDailySessionJpa session = new AgentDailySessionJpa();
        session.setId("s194-session-" + shortId());
        session.setAgentId(agentId);
        session.setSessionDate(LocalDate.now());
        session.setStatus(SessionStatus.OPEN);
        session.setOpenedAt(now);
        session.setCreatedAt(now);
        session.setUpdatedAt(now);
        return agentDailySessionRepository.saveAndFlush(session).getId();
    }
}
