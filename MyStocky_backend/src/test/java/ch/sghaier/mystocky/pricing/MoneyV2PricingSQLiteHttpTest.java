package ch.sghaier.mystocky.pricing;

import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.domain.entity.SetupStateJpa;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupStateRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingRequest;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.product.domain.ProductId;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.dao.DataAccessException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.http.MediaType;
import jakarta.persistence.EntityManagerFactory;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "jwt.secret=money-v2-pricing-sqlite-integration-secret",
        "logging.level.org.hibernate.SQL=DEBUG",
        "logging.level.org.hibernate.orm.jdbc.bind=TRACE"
})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class MoneyV2PricingSQLiteHttpTest {
    private static final String PRODUCT_ID = "money-v2-pricing-http-product";
    private static final String TEST_USERNAME = "money-v2-http-test";
    private static final String TEST_PASSWORD = "money-v2-http-test-secret";
    private static final String AGENT_USERNAME = "money-v2-http-agent";
    private static final String AGENT_PASSWORD = "money-v2-http-agent-secret";
    private static Path databasePath;

    @DynamicPropertySource
    static void sqliteProperties(DynamicPropertyRegistry registry) {
        databasePath = Path.of("target", "money-v2-pricing-" + UUID.randomUUID() + ".sqlite").toAbsolutePath();
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + databasePath);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "4");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private DataSource dataSource;
    @Autowired private EntityManagerFactory entityManagerFactory;
    @Autowired private JpaUserRepository users;
    @Autowired private JpaSetupStateRepository setupStates;
    @Autowired private MoneyV2ProductPricingUseCase pricingUseCase;
    @Autowired private PasswordEncoder passwordEncoder;
    @SpyBean private JpaProductRepository products;

    @BeforeEach
    void prepareIsolatedAuthenticatedTestFixture() {
        LocalDateTime now = LocalDateTime.now();
        if (setupStates.findAll().stream().noneMatch(state -> "DONE".equals(state.getStep()))) {
            SetupStateJpa setupState = new SetupStateJpa();
            setupState.setId("money-v2-http-test-setup");
            setupState.setStep("DONE");
            setupState.setCreatedAt(now);
            setupState.setUpdatedAt(now);
            setupState.setCompletedAt(now);
            setupStates.save(setupState);
        }
        if (users.findByUsername(TEST_USERNAME).isEmpty()) {
            users.save(testUser("money-v2-http-test-user", TEST_USERNAME, TEST_PASSWORD, "ADMIN", now));
        }
        if (users.findByUsername(AGENT_USERNAME).isEmpty()) {
            users.save(testUser("money-v2-http-agent-user", AGENT_USERNAME, AGENT_PASSWORD, "AGENT", now));
        }
        jdbcTemplate.update("INSERT OR IGNORE INTO categories (id, name, active) VALUES (?, ?, 1)",
                "money-v2-http-category", "Money v2 test category");
        jdbcTemplate.update("DELETE FROM company_settings");
        jdbcTemplate.update("""
                INSERT INTO company_settings (id, company_name, country, fiscal_country, currency, currency_decimals)
                VALUES ('money-v2-http-company', 'Money v2 HTTP test company', 'TN', 'TN', 'TND', 3)
                """);
        jdbcTemplate.update("DELETE FROM products WHERE id = ?", PRODUCT_ID);
        jdbcTemplate.update("""
                INSERT INTO products (id, sku, nom, categorie_id, actif, statut, base_unit,
                    pricing_schema_version, prix_achat, prix_vente, devise, taux_tva, tax_code)
                VALUES (?, ?, ?, 'money-v2-http-category', 1, 'ACTIVE', 'piece', 1, 12.5, 20.5, 'TND', 0.19, 'TVA_19')
                """, PRODUCT_ID, PRODUCT_ID, "Money v2 pricing integration product");
        jdbcTemplate.update("UPDATE products SET pricing_schema_version = 2 WHERE id = ?", PRODUCT_ID);
    }

    @AfterAll
    void deleteTemporaryDatabase() {
        if (databasePath == null) return;
        if (Boolean.getBoolean("moneyv2.test.keepDb")) {
            System.out.println("MONEYV2_TEST_DB=" + databasePath);
            return;
        }
        try {
            if (entityManagerFactory.isOpen()) entityManagerFactory.close();
            if (dataSource instanceof HikariDataSource hikariDataSource) hikariDataSource.close();
            Files.deleteIfExists(databasePath);
            Files.deleteIfExists(Path.of(databasePath + "-journal"));
            Files.deleteIfExists(Path.of(databasePath + "-wal"));
            Files.deleteIfExists(Path.of(databasePath + "-shm"));
        } catch (IOException exception) {
            throw new IllegalStateException("Could not delete temporary Money v2 integration database", exception);
        }
    }

    @Test
    void putReadsBackExactMoneyAndLeavesLegacyColumnsProtected() throws Exception {
        String token = loginAndGetJwt();
        String authorization = "Bearer " + token;
        MoneyV2PricingRequest request = new MoneyV2PricingRequest(
                new MoneyV2PriceDto("9007199254740993", "TND", 3, "HT", "money-scale-v1"),
                new MoneyV2PriceDto("10000", "TND", 3, "TTC", "money-scale-v1"));

        String responseBody = mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.schemaVersion").value(2))
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").value("9007199254740993"))
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").isString())
                .andExpect(jsonPath("$.purchaseReferenceHt.currencyCode").value("TND"))
                .andExpect(jsonPath("$.purchaseReferenceHt.currencyScale").value(3))
                .andExpect(jsonPath("$.purchaseReferenceHt.priceBasis").value("HT"))
                .andExpect(jsonPath("$.purchaseReferenceHt.scalePolicyVersion").value("money-scale-v1"))
                .andExpect(jsonPath("$.saleReferenceTtc.amountMinor").value("10000"))
                .andExpect(jsonPath("$.saleReferenceTtc.amountMinor").isString())
                .andExpect(jsonPath("$.saleReferenceTtc.currencyCode").value("TND"))
                .andExpect(jsonPath("$.saleReferenceTtc.currencyScale").value(3))
                .andExpect(jsonPath("$.saleReferenceTtc.priceBasis").value("TTC"))
                .andExpect(jsonPath("$.saleReferenceTtc.scalePolicyVersion").value("money-scale-v1"))
                .andReturn().getResponse().getContentAsString();

        JsonNode response = objectMapper.readTree(responseBody);
        assertEquals("12.5", response.path("historicalLegacy").path("purchaseAmount").asText());
        assertEquals("20.5", response.path("historicalLegacy").path("saleAmount").asText());

        mockMvc.perform(get("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").value("9007199254740993"))
                .andExpect(jsonPath("$.saleReferenceTtc.amountMinor").value("10000"))
                .andExpect(jsonPath("$.historicalLegacy.purchaseAmount").value("12.5"))
                .andExpect(jsonPath("$.historicalLegacy.saleAmount").value("20.5"));

        verify(products).replaceMoneyV2Pricing(PRODUCT_ID,
                9007199254740993L, "TND", 3, "HT", "money-scale-v1",
                10000L, "TND", 3, "TTC", "money-scale-v1");

        mockMvc.perform(patch("/api/produits/{productId}/pricing", PRODUCT_ID)
                        .header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"prixAchat":12.5,"prixVente":21.0,"devise":"TND","tauxTva":0.19}
                                """))
                .andExpect(status().isConflict());

        assertTrue(jdbcTemplate.queryForObject("""
                SELECT typeof(prix_achat_minor) = 'integer'
                    AND prix_achat_minor = 9007199254740993
                    AND typeof(prix_vente_minor) = 'integer'
                    AND prix_vente_minor = 10000
                    AND pricing_schema_version = 2
                    AND prix_achat_currency = 'TND' AND prix_achat_scale = 3
                    AND prix_achat_basis = 'HT' AND prix_achat_scale_policy = 'money-scale-v1'
                    AND prix_vente_currency = 'TND' AND prix_vente_scale = 3
                    AND prix_vente_basis = 'TTC' AND prix_vente_scale_policy = 'money-scale-v1'
                    AND prix_achat = 12.5 AND prix_vente = 20.5
                FROM products WHERE id = ?
                """, Boolean.class, PRODUCT_ID));

        assertThrows(DataAccessException.class, () ->
                jdbcTemplate.update("UPDATE products SET prix_vente = 21 WHERE id = ?", PRODUCT_ID));
        assertEquals(20.5, jdbcTemplate.queryForObject(
                "SELECT prix_vente FROM products WHERE id = ?", Double.class, PRODUCT_ID));
    }

    @Test
    void pricingEndpointsEnforceAdminOnlyWritesAndKeepAgentDescriptionUpdate() throws Exception {
        String adminToken = loginAndGetJwt();
        MoneyV2PricingRequest configuredPrice = new MoneyV2PricingRequest(
                new MoneyV2PriceDto("100000", "TND", 3, "HT", "money-scale-v1"),
                new MoneyV2PriceDto("200000", "TND", 3, "TTC", "money-scale-v1"));
        mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(configuredPrice)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purchaseReferenceHt.amountMinor").value("100000"))
                .andExpect(jsonPath("$.purchaseAgentTtc").doesNotExist());
        mockMvc.perform(get("/api/produits/{productId}", PRODUCT_ID)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricing.purchaseReferenceHt.amountMinor").value("100000"))
                .andExpect(jsonPath("$.pricing.purchaseAgentTtc").doesNotExist());

        String agentToken = loginAndGetJwt(AGENT_USERNAME, AGENT_PASSWORD);
        MoneyV2PricingRequest request = new MoneyV2PricingRequest(
                new MoneyV2PriceDto("1000", "TND", 3, "HT", "money-scale-v1"),
                new MoneyV2PriceDto("2000", "TND", 3, "TTC", "money-scale-v1"));

        mockMvc.perform(get("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purchaseReferenceHt").doesNotExist())
                .andExpect(jsonPath("$.historicalLegacy").doesNotExist())
                .andExpect(jsonPath("$.purchaseAgentTtc.amountMinor").value("119000"))
                .andExpect(jsonPath("$.purchaseAgentTtc.priceBasis").value("TTC"))
                .andExpect(jsonPath("$.purchaseTaxProjection.taxCode").value("TVA_19"))
                .andExpect(jsonPath("$.purchaseTaxProjection.appliedTaxRate").value("0.190"))
                .andExpect(jsonPath("$.purchaseTaxProjection.fiscalProfileId").value("TN_STANDARD"));

        mockMvc.perform(get("/api/produits/{productId}", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pricing.prixAchat").doesNotExist())
                .andExpect(jsonPath("$.pricing.prixAchatHt").doesNotExist())
                .andExpect(jsonPath("$.pricing.purchaseReferenceHt").doesNotExist())
                .andExpect(jsonPath("$.pricing.historicalLegacy").doesNotExist())
                .andExpect(jsonPath("$.pricing.purchaseAgentTtc.amountMinor").value("119000"))
                .andExpect(jsonPath("$.pricing.purchaseAgentTtc.priceBasis").value("TTC"))
                .andExpect(jsonPath("$.pricing.purchaseAgentTtcStatus").value("AVAILABLE"));

        mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/produits/{productId}/pricing", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prixAchat\":12.5}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/produits/{productId}/unit-hierarchy", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"baseUnit\":\"piece\",\"salePrices\":{\"box\":5}}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/produits/{productId}", PRODUCT_ID)
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"%s","nom":"Money v2 pricing integration product",
                                 "description":"description mise à jour","categorieId":"money-v2-http-category",
                                 "prix":{"prixAchat":12.5,"prixVente":20.5}}
                                """.formatted(PRODUCT_ID)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/produits/{productId}/pricing-v2", PRODUCT_ID))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void agentCanCreateProductWithInitialPrices() throws Exception {
        String agentToken = loginAndGetJwt(AGENT_USERNAME, AGENT_PASSWORD);
        String sku = "money-v2-agent-create-" + UUID.randomUUID();
        String request = """
                {"sku":"%s","nom":"Produit initialisé par agent",
                 "categorieId":"money-v2-http-category","taxCode":"TVA_19",
                 "prix":{"prixAchat":100.000,"prixVente":150.000,"devise":"TND",
                         "tvaApplicable":true,"tauxTva":0.190}}
                """.formatted(sku);

        String body = mockMvc.perform(post("/api/produits")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        var responseJson = objectMapper.readTree(body);
        assertTrue(responseJson.path("pricing").path("prixAchat").isMissingNode());
        assertTrue(responseJson.path("pricing").path("prixAchatHt").isMissingNode());
        assertEquals(2, responseJson.path("pricing").path("pricingSchemaVersion").asInt());
        assertEquals("AVAILABLE",
                responseJson.path("pricing").path("purchaseAgentTtcStatus").asText());
        assertEquals("119000",
                responseJson.path("pricing").path("purchaseAgentTtc").path("amountMinor").asText());
        assertEquals("TTC",
                responseJson.path("pricing").path("purchaseAgentTtc").path("priceBasis").asText());
        String productId = objectMapper.readTree(body).path("id").asText();
        assertTrue(!productId.isBlank());
        assertTrue(jdbcTemplate.queryForObject("""
                SELECT pricing_schema_version = 2
                    AND prix_achat IS NULL AND prix_vente IS NULL AND devise = 'TND'
                    AND prix_achat_minor = 100000 AND prix_achat_currency = 'TND'
                    AND prix_achat_scale = 3 AND prix_achat_basis = 'HT'
                    AND prix_achat_scale_policy = 'money-scale-v1'
                    AND prix_vente_minor = 150000 AND prix_vente_currency = 'TND'
                    AND prix_vente_scale = 3 AND prix_vente_basis = 'TTC'
                    AND prix_vente_scale_policy = 'money-scale-v1'
                    AND typeof(prix_achat_minor) = 'integer'
                    AND typeof(prix_vente_minor) = 'integer'
                FROM products WHERE id = ? AND sku = ?
                """, Boolean.class, productId, sku));
    }

    @Test
    void explicitlyProvidedZeroPurchasePriceIsPersistedAsZeroNotNull() throws Exception {
        String agentToken = loginAndGetJwt(AGENT_USERNAME, AGENT_PASSWORD);
        String sku = "money-v2-agent-zero-purchase-" + UUID.randomUUID();
        String request = """
                {"sku":"%s","nom":"Prix achat nul explicite",
                 "categorieId":"money-v2-http-category","taxCode":"TVA_19",
                 "prix":{"prixAchat":0.000,"prixVente":150.000,"devise":"TND"}}
                """.formatted(sku);

        String body = mockMvc.perform(post("/api/produits")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode response = objectMapper.readTree(body);
        assertEquals("0", response.path("pricing").path("purchaseAgentTtc")
                .path("amountMinor").asText());

        String productId = response.path("id").asText();
        assertTrue(jdbcTemplate.queryForObject("""
                SELECT pricing_schema_version = 2
                    AND prix_achat IS NULL
                    AND prix_achat_minor = 0
                    AND typeof(prix_achat_minor) = 'integer'
                    AND prix_achat_basis = 'HT'
                    AND prix_achat_currency = 'TND'
                FROM products WHERE id = ? AND sku = ?
                """, Boolean.class, productId, sku));
    }

    @Test
    void productCreationRejectsMissingPurchasePriceOrTaxCodeWithoutPersisting() throws Exception {
        String agentToken = loginAndGetJwt(AGENT_USERNAME, AGENT_PASSWORD);
        String missingPurchaseSku = "money-v2-missing-purchase-" + UUID.randomUUID();
        String missingPurchase = """
                {"sku":"%s","nom":"Prix achat absent","categorieId":"money-v2-http-category",
                 "taxCode":"TVA_19","prix":{"prixVente":150.000,"devise":"TND"}}
                """.formatted(missingPurchaseSku);
        mockMvc.perform(post("/api/produits")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(missingPurchase))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM products WHERE sku = ?", Integer.class, missingPurchaseSku));

        String missingTaxSku = "money-v2-missing-tax-" + UUID.randomUUID();
        String missingTax = """
                {"sku":"%s","nom":"Taxe absente","categorieId":"money-v2-http-category",
                 "prix":{"prixAchat":100.000,"prixVente":150.000,"devise":"TND"}}
                """.formatted(missingTaxSku);
        mockMvc.perform(post("/api/produits")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(missingTax))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM products WHERE sku = ?", Integer.class, missingTaxSku));

        String invalidTaxSku = "money-v2-invalid-tax-" + UUID.randomUUID();
        String invalidTax = """
                {"sku":"%s","nom":"Taxe inconnue","categorieId":"money-v2-http-category",
                 "taxCode":"UNKNOWN_TAX_CODE",
                 "prix":{"prixAchat":100.000,"prixVente":150.000,"devise":"TND"}}
                """.formatted(invalidTaxSku);
        mockMvc.perform(post("/api/produits")
                        .header("Authorization", "Bearer " + agentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidTax))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM products WHERE sku = ?", Integer.class, invalidTaxSku));
    }

    @Test
    void productCreationRollsBackProductWhenMoneyV2PersistenceFails() throws Exception {
        String agentToken = loginAndGetJwt(AGENT_USERNAME, AGENT_PASSWORD);
        String sku = "money-v2-create-rollback-" + UUID.randomUUID();
        jdbcTemplate.execute("""
                CREATE TRIGGER fail_money_v2_create
                BEFORE UPDATE OF pricing_schema_version ON products
                WHEN NEW.sku LIKE 'money-v2-create-rollback-%'
                BEGIN
                    SELECT RAISE(ABORT, 'injected Money v2 create persistence failure');
                END
                """);
        try {
            String request = """
                    {"sku":"%s","nom":"Rollback Money v2","categorieId":"money-v2-http-category",
                     "taxCode":"TVA_19",
                     "prix":{"prixAchat":100.000,"prixVente":150.000,"devise":"TND"}}
                    """.formatted(sku);
            mockMvc.perform(post("/api/produits")
                            .header("Authorization", "Bearer " + agentToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(request))
                    .andExpect(status().is5xxServerError());
            assertEquals(0, jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM products WHERE sku = ?", Integer.class, sku));
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS fail_money_v2_create");
        }
    }

    @Test
    void concurrentKeepAndSetPricingWritesDoNotLoseEitherUpdate() throws Exception {
        Currency tnd = new Currency("TND");
        ProductId productId = new ProductId(PRODUCT_ID);
        pricingUseCase.execute(new MoneyV2ProductPricingCommand(productId,
                PriceMutation.set(new Money(new java.math.BigDecimal("1.000"), tnd, PriceBasis.HT)),
                PriceMutation.set(new Money(new java.math.BigDecimal("2.000"), tnd, PriceBasis.TTC))));
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 3; round++) {
                long purchaseMinor = 4000L + round;
                long saleMinor = 3000L + round;
                CountDownLatch ready = new CountDownLatch(2);
                CountDownLatch start = new CountDownLatch(1);
                Future<?> purchaseUpdate = executor.submit(() -> {
                    ready.countDown();
                    awaitConcurrentStart(start);
                    return pricingUseCase.execute(new MoneyV2ProductPricingCommand(productId,
                            PriceMutation.set(new Money(java.math.BigDecimal.valueOf(purchaseMinor, 3),
                                    tnd, PriceBasis.HT)), PriceMutation.keep()));
                });
                Future<?> saleUpdate = executor.submit(() -> {
                    ready.countDown();
                    awaitConcurrentStart(start);
                    return pricingUseCase.execute(new MoneyV2ProductPricingCommand(productId,
                            PriceMutation.keep(), PriceMutation.set(new Money(
                                    java.math.BigDecimal.valueOf(saleMinor, 3), tnd, PriceBasis.TTC))));
                });

                assertTrue(ready.await(5, TimeUnit.SECONDS), "both pricing writers must be ready concurrently");
                start.countDown();
                purchaseUpdate.get(10, TimeUnit.SECONDS);
                saleUpdate.get(10, TimeUnit.SECONDS);
                assertTrue(jdbcTemplate.queryForObject("""
                        SELECT prix_achat_minor = ? AND prix_vente_minor = ?
                        FROM products WHERE id = ?
                        """, Boolean.class, purchaseMinor, saleMinor, PRODUCT_ID),
                        "both concurrent KEEP/SET mutations must survive in the persisted row");
            }
        } finally {
            executor.shutdownNow();
        }
    }

    private void awaitConcurrentStart(CountDownLatch start) {
        try {
            if (!start.await(5, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting for concurrent pricing start");
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted before concurrent pricing update", exception);
        }
    }

    @Test
    void sqlFailureThroughHttpLeavesBothPricesAndMetadataUnchanged() throws Exception {
        String authorization = "Bearer " + loginAndGetJwt();
        MoneyV2PricingRequest initial = new MoneyV2PricingRequest(
                new MoneyV2PriceDto("1000", "TND", 3, "HT", "money-scale-v1"),
                new MoneyV2PriceDto("2000", "TND", 3, "TTC", "money-scale-v1"));
        mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                        .header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(initial)))
                .andExpect(status().isOk());

        jdbcTemplate.execute("""
                CREATE TRIGGER fail_money_v2_http_update
                BEFORE UPDATE OF pricing_schema_version ON products
                WHEN NEW.id = 'money-v2-pricing-http-product'
                BEGIN
                    SELECT RAISE(ABORT, 'injected HTTP Money v2 persistence failure');
                END
                """);

        try {
            MoneyV2PricingRequest rejected = new MoneyV2PricingRequest(
                    new MoneyV2PriceDto("3000", "TND", 3, "HT", "money-scale-v1"),
                    new MoneyV2PriceDto("4000", "TND", 3, "TTC", "money-scale-v1"));
            int responseStatus = mockMvc.perform(put("/api/produits/{productId}/pricing-v2", PRODUCT_ID)
                            .header("Authorization", authorization)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(rejected)))
                    .andReturn().getResponse().getStatus();
            assertTrue(responseStatus >= 400, "SQL persistence failure must not return success");

            assertTrue(jdbcTemplate.queryForObject("""
                    SELECT pricing_schema_version = 2
                        AND prix_achat_minor = 1000 AND prix_vente_minor = 2000
                        AND prix_achat_currency = 'TND' AND prix_vente_currency = 'TND'
                        AND prix_achat_scale = 3 AND prix_vente_scale = 3
                        AND prix_achat_basis = 'HT' AND prix_vente_basis = 'TTC'
                        AND prix_achat_scale_policy = 'money-scale-v1'
                        AND prix_vente_scale_policy = 'money-scale-v1'
                    FROM products WHERE id = ?
                    """, Boolean.class, PRODUCT_ID));
        } finally {
            jdbcTemplate.execute("DROP TRIGGER IF EXISTS fail_money_v2_http_update");
        }
    }

    private String loginAndGetJwt() throws Exception {
        return loginAndGetJwt(TEST_USERNAME, TEST_PASSWORD);
    }

    private String loginAndGetJwt(String username, String password) throws Exception {
        String response = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new ch.sghaier.mystocky.dto.auth.LoginRequest(username, password))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String token = objectMapper.readTree(response).path("token").asText();
        assertTrue(!token.isBlank(), "Login must return a JWT for the dedicated test account");
        return token;
    }

    private UserJpa testUser(String id, String username, String password, String role, LocalDateTime now) {
        UserJpa user = new UserJpa();
        user.setId(id);
        user.setUsername(username);
        user.setNom(username);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(role);
        user.setActif(true);
        user.setAccountStatus("ACTIVE");
        user.setDateCreation(now);
        return user;
    }
}
