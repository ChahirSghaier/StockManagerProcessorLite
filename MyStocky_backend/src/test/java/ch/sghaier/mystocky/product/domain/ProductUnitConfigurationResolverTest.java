package ch.sghaier.mystocky.product.domain;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProductUnitConfigurationResolverTest {

    @Test
    void acceptsMatchingCanonicalAndCompatibilityRepresentations() {
        var result = ProductUnitConfigurationResolver.resolve(
                hierarchy("piece"),
                "pcs",
                "piece");

        assertEquals(new Unit("piece"), result.baseUnit());
        assertEquals(1, result.relations().size());
    }

    @Test
    void rejectsAProjectionContradictingTheCanonicalHierarchy() {
        IllegalStateException exception = assertThrows(IllegalStateException.class, () ->
                ProductUnitConfigurationResolver.resolve(hierarchy("piece"), "carton", null));

        assertTrue(exception.getMessage().contains("attributs.unitSystem.baseUnit"));
        assertTrue(exception.getMessage().contains("products.base_unit"));
    }

    @Test
    void rejectsAContradictoryLegacyRepresentation() {
        IllegalStateException exception = assertThrows(IllegalStateException.class, () ->
                ProductUnitConfigurationResolver.resolve(hierarchy("piece"), "piece", "carton"));

        assertTrue(exception.getMessage().contains("products.unit_system"));
    }

    @Test
    void usesTheProjectionOnlyForProductsWithoutCanonicalUnitSystem() {
        var result = ProductUnitConfigurationResolver.resolve(Map.of(), "gram", null);

        assertEquals(new Unit("gram"), result.baseUnit());
        assertTrue(result.relations().isEmpty());
    }

    @Test
    void rejectsAnIncompleteCanonicalUnitSystemInsteadOfFallingBackToProjection() {
        IllegalStateException exception = assertThrows(IllegalStateException.class, () ->
                ProductUnitConfigurationResolver.resolve(
                        Map.of("unitSystem", Map.of("rules", List.of())),
                        "piece",
                        null));

        assertTrue(exception.getMessage().contains("baseUnit est absent"));
    }

    @Test
    void rejectsRulesWithoutAPathToTheCanonicalBase() {
        IllegalStateException exception = assertThrows(IllegalStateException.class, () ->
                ProductUnitConfigurationResolver.resolve(
                        Map.of("unitSystem", Map.of(
                                "baseUnit", "piece",
                                "rules", List.of(Map.of(
                                        "fromUnit", "carton",
                                        "toUnit", "packet",
                                        "factor", 12
                                )))),
                        "piece",
                        null));

        assertTrue(exception.getMessage().contains("sans chemin"));
    }

    @Test
    void rejectsUnknownUnitNamesInsteadOfInferringTheirSemantics() {
        IllegalStateException exception = assertThrows(IllegalStateException.class, () ->
                ProductUnitConfigurationResolver.resolve(
                        Map.of("unitSystem", Map.of(
                                "baseUnit", "piece",
                                "rules", List.of(Map.of(
                                        "fromUnit", "mystery-box",
                                        "toUnit", "piece",
                                        "factor", 12
                                )))),
                        "piece",
                        null));

        assertTrue(exception.getMessage().contains("PRODUCT_UNIT_CONFIGURATION_INVALID"));
    }

    private Map<String, Object> hierarchy(String baseUnit) {
        return Map.of("unitSystem", Map.of(
                "baseUnit", baseUnit,
                "rules", List.of(Map.of(
                        "fromUnit", "carton",
                        "toUnit", baseUnit,
                        "factor", 24
                ))));
    }
}
