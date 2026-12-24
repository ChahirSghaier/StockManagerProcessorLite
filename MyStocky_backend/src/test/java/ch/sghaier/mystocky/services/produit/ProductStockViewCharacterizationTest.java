package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ProductStockViewCharacterizationTest {

    @Test
    void readsRulesFromAttributesWhenLegacyUnitSystemColumnIsBlank() {
        ProductJpa product = product("piece", null, hierarchy("piece", "carton", "piece", 24));

        ProductStockView view = ProductStockView.fromProductJpa(product);

        assertEquals("piece", view.baseUnit());
        assertEquals(1, view.rules().size());
        assertEquals("carton", view.rules().get(0).fromUnit());
        assertEquals("piece", view.rules().get(0).toUnit());
    }

    @Test
    void readsLegacyUnitSystemColumnWithoutAnyConversionRules() {
        ProductJpa product = product("piece", "piece", null);

        ProductStockView view = ProductStockView.fromProductJpa(product);

        assertEquals("piece", view.baseUnit());
        assertEquals(List.of(), view.rules());
    }

    @Test
    void equalBaseUnitDeclarationsInBothSourcesProduceNoConversionRulesWhenAttributesHaveNone() {
        ProductJpa product = product("piece", "piece", hierarchyWithoutRules("piece"));

        ProductStockView view = ProductStockView.fromProductJpa(product);

        assertEquals("piece", view.baseUnit());
        assertEquals(List.of(), view.rules());
    }

    @Test
    void attributesRemainTheCanonicalSourceWhenRepresentationsAgree() {
        ProductJpa product = product("piece", "piece", hierarchy("piece", "carton", "piece", 24));

        ProductStockView view = ProductStockView.fromProductJpa(product);

        assertEquals("piece", view.baseUnit());
        assertEquals(1, view.rules().size());
    }

    @Test
    void rejectsContradictoryLegacyUnitSystemColumn() {
        ProductJpa product = product("piece", "carton", hierarchy("piece", "carton", "piece", 24));

        IllegalStateException exception = assertThrows(IllegalStateException.class,
                () -> ProductStockView.fromProductJpa(product));
        org.junit.jupiter.api.Assertions.assertTrue(exception.getMessage().contains("products.unit_system"));
    }

    @Test
    void rejectsProjectionContradictingCanonicalHierarchy() {
        ProductJpa product = product("carton", null, hierarchy("piece", "carton", "piece", 24));

        IllegalStateException exception = assertThrows(IllegalStateException.class,
                () -> ProductStockView.fromProductJpa(product));
        org.junit.jupiter.api.Assertions.assertTrue(exception.getMessage().contains("products.base_unit"));
    }

    private ProductJpa product(String baseUnit, String legacyUnitSystem, String attributes) {
        ProductJpa product = new ProductJpa();
        product.setId("P-HISTORY");
        product.setBaseUnit(baseUnit);
        product.setUnitSystem(legacyUnitSystem);
        product.setAttributs(attributes);
        return product;
    }

    private String hierarchy(String baseUnit, String from, String to, int factor) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of(
                    "unitSystem", Map.of(
                            "baseUnit", baseUnit,
                            "rules", List.of(Map.of("fromUnit", from, "toUnit", to, "factor", factor))
                    )
            ));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private String hierarchyWithoutRules(String baseUnit) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of(
                    "unitSystem", Map.of("baseUnit", baseUnit, "rules", List.of())
            ));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
