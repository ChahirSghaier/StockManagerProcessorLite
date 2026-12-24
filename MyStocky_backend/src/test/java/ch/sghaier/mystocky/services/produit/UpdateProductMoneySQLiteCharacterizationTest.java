package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.application.UpdateProductCommand;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.services.SetupStateService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.core.Ordered;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Characterizes the migrated Product/Pricing write path without changing production persistence. */
@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles({"prod", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
        "spring.sql.init.mode=never",
        "JWT_SECRET=s19-money-v2-sqlite-characterization"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestExecutionListeners(listeners = UpdateProductMoneySQLiteCharacterizationTest.DatabaseCleanupListener.class,
        mergeMode = TestExecutionListeners.MergeMode.MERGE_WITH_DEFAULTS)
class UpdateProductMoneySQLiteCharacterizationTest {

    private static final Path TARGET_DIR = Path.of("target").toAbsolutePath().normalize();
    private static final Path DATABASE_PATH = TARGET_DIR.resolve("s19-money-v2-" + UUID.randomUUID() + ".db");
    private static final String CATEGORY_ID = "S19-MONEY-V2-CATEGORY";
    private static final List<String> VALUES = List.of(
            "0", "0.001", "1.001", "10.001", "10.000", "999999999.999", "999999999999999999.999");

    static {
        validateDatabasePath();
        deleteDatabaseFiles();
    }

    @DynamicPropertySource
    static void isolatedSqlite(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + DATABASE_PATH);
        registry.add("spring.datasource.driver-class-name", () -> "org.sqlite.JDBC");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JpaCategoryRepository categories;
    @Autowired private JpaProductRepository products;
    @MockBean private SetupStateService setupStateService;
    @SpyBean private UpdateProductUseCase updateProductUseCase;
    @SpyBean private ProductPricingPort productPricingPort;

    @BeforeEach
    void completeSetupForAuthenticatedRequests() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
    }

    @Test
    @WithMockUser(username = "s19-money-v2-proof", roles = "ADMIN")
    void characterizesMigratedPricingPatchFromHttpThroughSqliteReadback() throws Exception {
        createCategory();

        for (String value : VALUES) {
            characterizeValue(value);
        }

        characterizeNullVersusExplicitZero();
    }

    private void characterizeValue(String text) throws Exception {
        BigDecimal expected = new BigDecimal(text);
        ProductJpa product = createProduct();
        ObjectNode payload = objectMapper.createObjectNode()
                .put("prixAchat", expected)
                .put("prixVente", expected)
                .put("devise", "TND")
                .put("tvaApplicable", false)
                .put("tauxTva", BigDecimal.ZERO);

        clearInvocations(updateProductUseCase, productPricingPort);
        MvcResult result = mockMvc.perform(patch("/api/produits/{prod_id}/pricing", product.getId())
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(payload)))
                .andExpect(status().isOk())
                .andReturn();

        UpdateProductCommand command = capturedCommand(product.getId());
        assertEquals(0, expected.compareTo(command.pricingChange().purchasePrice()), "command purchase " + text);
        assertEquals(0, expected.compareTo(command.pricingChange().salePrice()), "command sale " + text);
        assertEquals(expected.scale(), command.pricingChange().purchasePrice().scale(), "DTO scale purchase " + text);
        assertEquals(expected.scale(), command.pricingChange().salePrice().scale(), "DTO scale sale " + text);

        ProductPricing domainPricing = capturedPricing(product.getId());
        Money purchase = domainPricing.purchasePrice().orElseThrow();
        Money sale = domainPricing.baseSalePrice().orElseThrow();
        assertAmount(expected, purchase.amount(), "domain purchase " + text);
        assertAmount(expected, sale.amount(), "domain sale " + text);

        ProductJpa readBack = products.findById(product.getId()).orElseThrow();
        SqlValue sqlPurchase = readSqlValue(product.getId(), "prix_achat");
        SqlValue sqlSale = readSqlValue(product.getId(), "prix_vente");
        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode responsePricing = response.path("pricing");

        assertNotNull(readBack.getPrixAchat(), "JPA purchase readback " + text);
        assertNotNull(readBack.getPrixVente(), "JPA sale readback " + text);
        assertNotNull(sqlPurchase.storageType(), "SQLite purchase storage class " + text);
        assertNotNull(sqlSale.storageType(), "SQLite sale storage class " + text);
        assertTrue(responsePricing.hasNonNull("prixAchat"), "HTTP purchase response " + text);
        assertTrue(responsePricing.hasNonNull("prixVente"), "HTTP sale response " + text);

        System.out.printf(
                "S19 Money v2 input=%s(scale=%d) | purchase SQL=%s/%s exact=%s match=%s JPA=%s(scale=%d) HTTP=%s | sale SQL=%s/%s exact=%s match=%s JPA=%s(scale=%d) HTTP=%s%n",
                text, expected.scale(), sqlPurchase.storageType(), sqlPurchase.displayValue(),
                sqlPurchase.exactValue().toPlainString(), exact(expected, sqlPurchase.exactValue()),
                readBack.getPrixAchat().toPlainString(), readBack.getPrixAchat().scale(),
                responsePricing.path("prixAchat"),
                sqlSale.storageType(), sqlSale.displayValue(), sqlSale.exactValue().toPlainString(),
                exact(expected, sqlSale.exactValue()), readBack.getPrixVente().toPlainString(),
                readBack.getPrixVente().scale(), responsePricing.path("prixVente"));
    }

    private void characterizeNullVersusExplicitZero() throws Exception {
        ProductJpa product = createProduct();
        ObjectNode payload = objectMapper.createObjectNode()
                .put("prixVente", BigDecimal.ZERO)
                .put("devise", "TND")
                .put("tvaApplicable", false)
                .put("tauxTva", BigDecimal.ZERO);

        clearInvocations(updateProductUseCase, productPricingPort);
        mockMvc.perform(patch("/api/produits/{prod_id}/pricing", product.getId())
                        .with(SecurityMockMvcRequestPostProcessors.csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(payload)))
                .andExpect(status().isOk());

        ProductPricing domainPricing = capturedPricing(product.getId());
        assertTrue(domainPricing.purchasePrice().isEmpty(), "absent purchase price remains absent in domain");
        assertEquals(0, domainPricing.baseSalePrice().orElseThrow().amount().compareTo(BigDecimal.ZERO));

        SqlValue purchase = readSqlValue(product.getId(), "prix_achat");
        SqlValue sale = readSqlValue(product.getId(), "prix_vente");
        assertEquals("null", purchase.storageType(), "SQL NULL must remain absent");
        assertEquals(0, sale.exactValue().compareTo(BigDecimal.ZERO), "explicit zero must persist as zero");
        assertTrue(!"null".equals(sale.storageType()), "explicit zero must not become SQL NULL");
        System.out.printf("S19 Money v2 NULL/0 | purchase SQL=%s | sale SQL=%s/%s%n",
                purchase.storageType(), sale.storageType(), sale.displayValue());
    }

    private UpdateProductCommand capturedCommand(String productId) {
        var captor = org.mockito.ArgumentCaptor.forClass(UpdateProductCommand.class);
        verify(updateProductUseCase, times(1)).execute(captor.capture());
        assertEquals(productId, captor.getValue().productId().value());
        return captor.getValue();
    }

    private ProductPricing capturedPricing(String productId) {
        var captor = org.mockito.ArgumentCaptor.forClass(ProductPricing.class);
        verify(productPricingPort, times(1)).save(eq(new ProductId(productId)), captor.capture(), any(Unit.class));
        return captor.getValue();
    }

    private ProductJpa createProduct() {
        ProductJpa product = new ProductJpa();
        product.setId(UUID.randomUUID().toString());
        product.setSku("S19M-" + UUID.randomUUID());
        product.setNom("S19 Money v2 SQLite characterization");
        product.setCategorieId(CATEGORY_ID);
        product.setActif(true);
        product.setStatut("ACTIVE");
        product.setBaseUnit("piece");
        product.setAttributs("{}");
        product.setPrixAchat(null);
        product.setPrixVente(null);
        product.setDevise(null);
        product.setTauxTva(BigDecimal.ZERO);
        product.setDateCreation(LocalDateTime.now());
        product.setDateModification(LocalDateTime.now());
        return products.saveAndFlush(product);
    }

    private void createCategory() {
        CategoryJpa category = new CategoryJpa();
        category.setId(CATEGORY_ID);
        category.setName("S19 Money v2 characterization");
        category.setActive(true);
        category.setCreatedAt(LocalDateTime.now());
        category.setUpdatedAt(LocalDateTime.now());
        categories.saveAndFlush(category);
    }

    private SqlValue readSqlValue(String productId, String column) {
        return jdbcTemplate.queryForObject(
                "SELECT typeof(" + column + ") AS storage_type, quote(" + column
                        + ") AS quoted_value, " + column + " AS stored_value FROM products WHERE id = ?",
                (ResultSet rs, int rowNum) -> {
                    String type = rs.getString("storage_type");
                    Object raw = rs.getObject("stored_value");
                    BigDecimal exactValue = switch (type) {
                        case "null" -> null;
                        case "integer" -> BigDecimal.valueOf(((Number) raw).longValue());
                        case "real" -> new BigDecimal(((Number) raw).doubleValue());
                        case "text" -> new BigDecimal(rs.getString("stored_value"));
                        default -> throw new SQLException("Unexpected SQLite storage class: " + type);
                    };
                    return new SqlValue(type, rs.getString("quoted_value"), exactValue);
                },
                productId);
    }

    private static void assertAmount(BigDecimal expected, BigDecimal actual, String label) {
        assertEquals(0, expected.compareTo(actual), label);
        assertEquals(expected.scale(), actual.scale(), label + " scale");
    }

    private static boolean exact(BigDecimal expected, BigDecimal actual) {
        return actual != null && expected.compareTo(actual) == 0;
    }

    private static void validateDatabasePath() {
        Path businessDatabase = Path.of("smplite.db").toAbsolutePath().normalize();
        if (!DATABASE_PATH.startsWith(TARGET_DIR) || DATABASE_PATH.equals(businessDatabase)) {
            throw new IllegalStateException("Money characterization database is not isolated under target");
        }
    }

    private static void deleteDatabaseFiles() {
        try {
            Files.deleteIfExists(DATABASE_PATH);
            Files.deleteIfExists(Path.of(DATABASE_PATH + "-journal"));
            Files.deleteIfExists(Path.of(DATABASE_PATH + "-wal"));
            Files.deleteIfExists(Path.of(DATABASE_PATH + "-shm"));
        } catch (IOException exception) {
            throw new IllegalStateException("Could not clean isolated Money characterization database", exception);
        }
    }

    private record SqlValue(String storageType, String displayValue, BigDecimal exactValue) {}

    public static class DatabaseCleanupListener implements TestExecutionListener, Ordered {
        @Override
        public int getOrder() {
            return 1000;
        }

        @Override
        public void afterTestClass(TestContext context) {
            validateDatabasePath();
            deleteDatabaseFiles();
        }
    }
}
