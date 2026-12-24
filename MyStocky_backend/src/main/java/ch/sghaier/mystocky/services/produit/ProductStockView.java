package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.product.domain.ProductUnitConfigurationResolver;
import ch.sghaier.mystocky.utilities.UnitNormalizer;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;

public record ProductStockView(
        String productId,
        Set<String> stockUnitKeys,
        String baseUnit,
        List<UnitRule> rules
) {

    public record UnitRule(String fromUnit, String toUnit, BigDecimal factor) {}


    public static ProductStockView fromProductJpa(ProductJpa jpa) {
        if (jpa == null) return new ProductStockView("-", Set.of(), DEFAULT_BASE_UNIT, List.of());

        String id = jpa.getId();
        ProductUnitConfigurationResolver.Configuration config =
                ProductUnitConfigurationResolver.resolve(parseAttributsMap(jpa.getAttributs()),
                        jpa.getBaseUnit(), jpa.getUnitSystem());
        String stockUnit = UnitNormalizer.normalize(config.baseUnit().code());

        // Stock is tracked in the base unit; commercial units are converted via StockUnitConverter.
        Set<String> keys = new java.util.LinkedHashSet<>();
        keys.add(stockUnit);

        List<UnitRule> rules = config.relations().stream()
                .map(relation -> new UnitRule(relation.parent().code(), relation.child().code(), relation.factor()))
                .toList();
        return new ProductStockView(id, keys, config.baseUnit().code(), rules);
    }

    private static Map<String, Object> parseAttributsMap(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) return new java.util.LinkedHashMap<>();
        try {
            var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            Map<String, Object> result = mapper.readValue(json,
                    new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
            return result != null ? result : new java.util.LinkedHashMap<>();
        } catch (Exception e) {
            throw new IllegalStateException("PRODUCT_UNIT_CONFIGURATION_INVALID: attributs JSON invalide", e);
        }
    }

    private static final String DEFAULT_BASE_UNIT = "piece";
}
