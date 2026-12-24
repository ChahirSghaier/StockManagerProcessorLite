package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.product.domain.ProductId;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.security.test.context.support.WithMockUser;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = MyStockyApplication.class)
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles({"sqlite-validate", "jpa"})
@TestPropertySource(properties = {
        "application.bootstrap.mode=SAFE",
        "mystocky.seed.default-users=false"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class S19_3PrecisionRoundTripIntegrationTest {

    private static final Path TARGET_DIR = Path.of("target").toAbsolutePath().normalize();
    private static final String DATABASE_ID = System.getProperty("s19-3-database-id", UUID.randomUUID().toString());
    private static final Path DATABASE_PATH = TARGET_DIR.resolve("s19-3-precision-" + DATABASE_ID + ".db");
    private static final List<String> TEST_VALUES = List.of("0.001", "10.001", "999999999.999");
    private static final String CATEGORY_ID = "S19-3-PRECISION-CATEGORY";

    static {
        validateTemporaryDatabasePath();
        try {
            deleteTemporaryDatabaseFiles();
        } catch (IOException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JpaCategoryRepository categoryRepository;
    @Autowired private JpaCompanySettingsRepository companySettingsRepository;
    @Autowired private JpaProductRepository productRepository;
    @Autowired private MoneyV2ProductPricingUseCase moneyV2Pricing;
    @Autowired private HikariDataSource dataSource;

    @DynamicPropertySource
    static void isolatedSqlite(DynamicPropertyRegistry registry) {
        Path activeDatabase = Path.of("smplite.db").toAbsolutePath().normalize();
        if (!DATABASE_PATH.startsWith(TARGET_DIR) || DATABASE_PATH.equals(activeDatabase)) {
            throw new IllegalStateException("S19.3 proof database is not isolated under target");
        }
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + DATABASE_PATH);
    }

    @AfterAll
    void removeTemporaryDatabase() throws IOException {
        dataSource.close();
        validateTemporaryDatabasePath();
        deleteTemporaryDatabaseFiles();
    }

    private static void validateTemporaryDatabasePath() {
        if (!DATABASE_ID.matches("[0-9a-fA-F-]{36}")
                || !DATABASE_PATH.startsWith(TARGET_DIR)
                || DATABASE_PATH.equals(Path.of("smplite.db").toAbsolutePath().normalize())) {
            throw new IllegalStateException("S19.3 proof database is not isolated under target");
        }
    }

    private static void deleteTemporaryDatabaseFiles() throws IOException {
        Files.deleteIfExists(DATABASE_PATH);
        Files.deleteIfExists(Path.of(DATABASE_PATH + "-wal"));
        Files.deleteIfExists(Path.of(DATABASE_PATH + "-shm"));
    }

    @BeforeEach
    void createCategoryInTemporaryDatabase() {
        companySettingsRepository.deleteAll();
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
        CategoryJpa category = new CategoryJpa();
        category.setId(CATEGORY_ID);
        category.setName("S19.3 precision proof");
        category.setActive(true);
        category.setCreatedAt(LocalDateTime.now());
        category.setUpdatedAt(LocalDateTime.now());
        categoryRepository.saveAndFlush(category);
    }

    @Test
    @WithMockUser(username = "s19-3-precision-proof", roles = "ADMIN")
    void preservesThreeDecimalTndPricesAcrossProductV1AndSqlite() throws Exception {
        List<Executable> assertions = new ArrayList<>();

        for (String value : TEST_VALUES) {
            verifyRoundTrip("prixAchat", value, "8.321", assertions);
            verifyRoundTrip("prixVente", value, "7.123", assertions);
        }

        assertAll("S19.3 six price round-trips", assertions);
    }

    private void verifyRoundTrip(
            String testedField,
            String value,
            String otherFieldValue,
            List<Executable> assertions
    ) throws Exception {
        String sku = "S19P-" + testedField + "-" + value.replace('.', '-');
        BigDecimal expected = new BigDecimal(value);
        ObjectNode requestJson = objectMapper.createObjectNode()
                .put("sku", sku)
                .put("nom", "S19.3 precision proof")
                .put("categorieId", CATEGORY_ID)
                .put("taxCode", "EXO_0");
        ObjectNode pricingJson = requestJson.putObject("prix");
        BigDecimal purchase = "prixAchat".equals(testedField)
                ? expected : new BigDecimal(otherFieldValue);
        BigDecimal sale = "prixVente".equals(testedField)
                ? expected : new BigDecimal(otherFieldValue);
        pricingJson.put("prixAchat", purchase);
        pricingJson.put("prixVente", sale);
        pricingJson.put("devise", "TND");
        pricingJson.put("tvaApplicable", false);
        pricingJson.put("tauxTva", BigDecimal.ZERO);

        String requestBody = objectMapper.writeValueAsString(requestJson);
        MvcResult postResult = mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode createdJson = objectMapper.readTree(postResult.getResponse().getContentAsString());
        String productId = createdJson.path("id").asText();
        assertNotEquals("", productId, "POST response must contain the generated product ID");

        var canonicalPricing = moneyV2Pricing.read(new ProductId(productId)).pricing();
        BigDecimal domainValue = "prixAchat".equals(testedField)
                ? canonicalPricing.purchasePrice().orElseThrow().amount()
                : canonicalPricing.baseSalePrice().orElseThrow().amount();

        ProductJpa repositoryValue = productRepository.findById(productId).orElseThrow();
        BigDecimal readBackValue = "prixAchat".equals(testedField)
                ? amount(repositoryValue.getPrixAchatMinor(), repositoryValue.getPrixAchatScale())
                : amount(repositoryValue.getPrixVenteMinor(), repositoryValue.getPrixVenteScale());
        SqlValue sqliteValue = readSqlValue(productId, testedField);

        MvcResult getResult = mockMvc.perform(get("/api/produits/{id}", productId))
                .andExpect(status().isOk())
                .andReturn();
        String responseBody = getResult.getResponse().getContentAsString();
        JsonNode responseJson = objectMapper.readTree(responseBody);
        String unitPriceProperty = "prixAchat".equals(testedField)
                ? "purchasePriceMoneyByUnit" : "salePriceMoneyByUnit";
        JsonNode serializedValue = responseJson.path("unitHierarchy").path(unitPriceProperty).path("piece");
        BigDecimal jsonValue = amount(new BigDecimal(serializedValue.path("amountMinor").asText()).longValueExact(),
                serializedValue.path("currencyScale").asInt());
        ProduitResponse reconstructedResponse = objectMapper.readValue(responseBody, ProduitResponse.class);
        var reconstructedMoney = "prixAchat".equals(testedField)
                ? reconstructedResponse.getUnitHierarchy().getPurchasePriceMoneyByUnit().get("piece")
                : reconstructedResponse.getUnitHierarchy().getSalePriceMoneyByUnit().get("piece");
        BigDecimal reconstructedValue = amount(new BigDecimal(reconstructedMoney.amountMinor()).longValueExact(),
                reconstructedMoney.currencyScale());

        System.out.printf(
                "S19.3 %s=%s | SQLite type=%s minor=%d scale=%d | repository=%s | GET Money v2=%s%n",
                testedField, value, sqliteValue.storageType(), sqliteValue.amountMinor(), sqliteValue.scale(),
                readBackValue.toPlainString(), serializedValue
        );

        String label = testedField + "=" + value;
        JsonNode serializedRequest = objectMapper.readTree(requestBody);
        BigDecimal postedJsonValue = serializedRequest.path("prix").path(testedField).decimalValue();
        String referenceName = "prixAchat".equals(testedField) ? "purchaseReferenceHt" : "saleReferenceTtc";
        JsonNode createdReference = createdJson.path("pricing").path(referenceName);
        assertions.add(() -> assertDecimalEquals(expected, postedJsonValue, label + " JSON POST token"));
        assertions.add(() -> assertDecimalEquals(expected, domainValue, label + " Money v2 application read-back"));
        assertions.add(() -> assertDecimalEquals(expected, sqliteValue.exactValue(),
                label + " exact Money v2 SQLite amount"));
        assertions.add(() -> assertEquals(expected.movePointRight(3).longValueExact(), sqliteValue.amountMinor(),
                label + " canonical SQLite minor units"));
        assertions.add(() -> assertDecimalEquals(expected, readBackValue, label + " JpaProductRepository read-back"));
        assertions.add(() -> assertDecimalEquals(expected, jsonValue, label + " GET JSON number"));
        assertions.add(() -> assertDecimalEquals(expected, reconstructedValue, label + " reconstructed response DTO"));
        assertions.add(() -> assertEquals(3, createdReference.path("currencyScale").asInt(),
                label + " create response DTO scale"));
        assertions.add(() -> assertEquals(3, domainValue.scale(), label + " Money v2 application scale"));
        assertions.add(() -> assertEquals(3, readBackValue.scale(), label + " repository scale"));
        assertions.add(() -> assertEquals(3, reconstructedValue.scale(), label + " response DTO scale"));
        assertions.add(() -> assertNotNull(sqliteValue.storageType(), label + " SQLite storage class"));
    }

    private SqlValue readSqlValue(String productId, String field) {
        String column = switch (field) {
            case "prixAchat" -> "prix_achat_minor";
            case "prixVente" -> "prix_vente_minor";
            default -> throw new IllegalArgumentException("Unsupported price field: " + field);
        };
        String currencyColumn = "prixAchat".equals(field) ? "prix_achat_currency" : "prix_vente_currency";
        String scaleColumn = "prixAchat".equals(field) ? "prix_achat_scale" : "prix_vente_scale";
        String basisColumn = "prixAchat".equals(field) ? "prix_achat_basis" : "prix_vente_basis";
        String policyColumn = "prixAchat".equals(field) ? "prix_achat_scale_policy" : "prix_vente_scale_policy";
        return jdbcTemplate.queryForObject(
                "select typeof(" + column + ") as storage_type, " + column + " as amount_minor, "
                        + currencyColumn + " as currency_code, " + scaleColumn + " as currency_scale, "
                        + basisColumn + " as price_basis, " + policyColumn + " as scale_policy "
                        + "from products where id = ?",
                (ResultSet rs, int rowNum) -> {
                    return new SqlValue(rs.getString("storage_type"), rs.getLong("amount_minor"),
                            rs.getString("currency_code"), rs.getInt("currency_scale"),
                            rs.getString("price_basis"), rs.getString("scale_policy"));
                },
                productId
        );
    }

    private static BigDecimal amount(Long amountMinor, Integer scale) {
        return amountMinor == null || scale == null ? null : BigDecimal.valueOf(amountMinor, scale);
    }

    private static void assertDecimalEquals(BigDecimal expected, BigDecimal actual, String boundary) {
        assertNotNull(actual, boundary + " must not be null");
        assertEquals(0, expected.compareTo(actual),
                boundary + ": expected " + expected.toPlainString() + " but was " + actual.toPlainString());
    }

    private record SqlValue(String storageType, long amountMinor, String currencyCode, int scale,
                            String priceBasis, String scalePolicy) {
        private BigDecimal exactValue() {
            return BigDecimal.valueOf(amountMinor, scale);
        }
    }
}
