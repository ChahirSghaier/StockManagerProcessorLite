package ch.sghaier.mystocky.product.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.ProductStatus;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProductJpaMapperTest {

    private final ProductJpaMapper mapper = new ProductJpaMapper(new ObjectMapper());

    @Test
    void writingAUnitHierarchySynchronizesJsonAndCompatibilityColumns() throws Exception {
        ProductJpa entity = new ProductJpa();
        entity.setId("P-1");
        Product product = product("piece");

        mapper.apply(product, entity, "user-1", null, true);

        Map<?, ?> attributes = new ObjectMapper().readValue(entity.getAttributs(), Map.class);
        Map<?, ?> unitSystem = (Map<?, ?>) attributes.get("unitSystem");
        assertEquals("piece", unitSystem.get("baseUnit"));
        assertEquals("piece", entity.getBaseUnit());
        assertEquals("piece", entity.getUnitSystem());
    }

    @Test
    void readingAContradictoryProjectionFailsWithAnExplicitDiagnostic() {
        ProductJpa entity = new ProductJpa();
        entity.setId("P-2");
        entity.setBaseUnit("carton");
        entity.setAttributs("{\"unitSystem\":{\"baseUnit\":\"piece\",\"rules\":[]}}");

        IllegalStateException exception = assertThrows(IllegalStateException.class, () -> mapper.toDomain(entity));

        assertTrue(exception.getMessage().contains("PRODUCT_UNIT_CONFIGURATION_INVALID"));
    }

    @Test
    void v2ProductUpdatePreservesLegacyJsonPricesInsteadOfRewritingThem() throws Exception {
        ProductJpa entity = new ProductJpa();
        entity.setId("P-3");
        entity.setUnitPricingSchemaVersion(2);
        entity.setPrixVente(new BigDecimal("99.000"));
        entity.setAttributs("{\"unitPricing\":{\"vente\":{\"piece\":4.000,\"box\":9.000}},"
                + "\"unitPrices\":{\"sale\":{\"case\":8.000}}}");
        Map<?, ?> before = new ObjectMapper().readValue(entity.getAttributs(), Map.class);

        Map<String, Object> replacement = new LinkedHashMap<>();
        replacement.put("unitPricing", Map.of("vente", Map.of("piece", new BigDecimal("99.000"),
                "box", new BigDecimal("90.000"))));
        replacement.put("unitPrices", Map.of("sale", Map.of("case", new BigDecimal("80.000"))));
        replacement.put("color", "blue");

        mapper.apply(product("piece"), entity, "user-1", replacement, false);

        Map<?, ?> after = new ObjectMapper().readValue(entity.getAttributs(), Map.class);
        assertEquals(before.get("unitPricing"), after.get("unitPricing"));
        assertEquals(before.get("unitPrices"), after.get("unitPrices"));
        assertEquals("blue", after.get("color"));
    }

    @Test
    void v2ProductDoesNotReceiveBaseSalePriceInLegacyJson() throws Exception {
        ProductJpa entity = new ProductJpa();
        entity.setId("P-4");
        entity.setUnitPricingSchemaVersion(2);
        entity.setPrixVente(new BigDecimal("10.000"));

        mapper.apply(product("piece"), entity, "user-1", Map.of("color", "green"), false);

        Map<?, ?> attributes = new ObjectMapper().readValue(entity.getAttributs(), Map.class);
        assertEquals("green", attributes.get("color"));
        assertTrue(!attributes.containsKey("unitPricing"));
        assertTrue(!attributes.containsKey("unitPrices"));
    }

    @Test
    void v1ProductRetainsLegacyBaseSalePriceSynchronization() throws Exception {
        ProductJpa entity = new ProductJpa();
        entity.setId("P-5");
        entity.setUnitPricingSchemaVersion(1);
        entity.setPrixVente(new BigDecimal("10.000"));

        mapper.apply(product("piece"), entity, "user-1", null, true);

        Map<?, ?> attributes = new ObjectMapper().readValue(entity.getAttributs(), Map.class);
        Map<?, ?> unitPricing = (Map<?, ?>) attributes.get("unitPricing");
        Map<?, ?> salePrices = (Map<?, ?>) unitPricing.get("vente");
        assertTrue(salePrices.containsKey("piece"));
    }

    private Product product(String baseUnit) {
        Unit base = new Unit(baseUnit);
        return new Product(
                new ProductId("P-1"),
                new ProductIdentity("SKU-1", "Product", null, null, null),
                new ProductStatus(true, "EN_STOCK"),
                base,
                UnitHierarchy.from(base, Packaging.empty()),
                Packaging.empty());
    }
}
