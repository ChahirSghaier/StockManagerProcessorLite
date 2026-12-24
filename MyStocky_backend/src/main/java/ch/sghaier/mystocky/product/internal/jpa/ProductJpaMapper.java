package ch.sghaier.mystocky.product.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.ProductStatus;
import ch.sghaier.mystocky.product.domain.ProductUnitConfigurationResolver;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class ProductJpaMapper {
    private static final TypeReference<Map<String, Object>> ATTRIBUTES_TYPE = new TypeReference<>() {};
    private final ObjectMapper objectMapper;

    public ProductJpaMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public Product toDomain(ProductJpa entity) {
        Map<String, Object> attributes = readAttributes(entity.getAttributs());
        ProductUnitConfigurationResolver.Configuration configuration =
                ProductUnitConfigurationResolver.resolve(attributes, entity.getBaseUnit(), entity.getUnitSystem());
        UnitHierarchy hierarchy = UnitHierarchy.from(configuration.baseUnit(),
                new Packaging(configuration.relations()));
        List<PackagingRelation> relations = configuration.relations();
        Packaging packaging = new Packaging(relations);
        return new Product(new ProductId(entity.getId()),
                new ProductIdentity(entity.getSku(), entity.getNom(), entity.getDescription(), entity.getCategorieId(), entity.getCodeBarres()),
                new ProductStatus(Boolean.TRUE.equals(entity.getActif()), entity.getStatut()),
                hierarchy.baseUnit(), hierarchy, packaging);
    }

    public Map<String, Object> readAttributes(String json) {
        if (json == null || json.isBlank()) return new LinkedHashMap<>();
        try {
            Map<String, Object> parsed = objectMapper.readValue(json, ATTRIBUTES_TYPE);
            return parsed == null ? new LinkedHashMap<>() : new LinkedHashMap<>(parsed);
        } catch (Exception exception) {
            throw new IllegalStateException("Attributs produit JSON invalides", exception);
        }
    }

    public void apply(Product product, ProductJpa entity, String modifiedBy,
                      Map<String, Object> replacementAttributes, boolean persistStructure) {
        int unitPricingSchemaVersion = unitPricingSchemaVersion(entity);
        Map<String, Object> existingAttributes = readAttributes(entity.getAttributs());
        entity.setSku(product.identity().sku());
        entity.setNom(product.identity().name());
        entity.setDescription(product.identity().description());
        entity.setCategorieId(product.identity().categoryId());
        entity.setCodeBarres(product.identity().barcode());
        entity.setActif(product.status().active());
        entity.setStatut(product.status().code());
        entity.setBaseUnit(product.baseUnit().code());
        if (persistStructure) entity.setUnitSystem(product.baseUnit().code());
        entity.setDateModification(LocalDateTime.now());
        entity.setModifieParUserId(modifiedBy);

        Map<String, Object> attributes = replacementAttributes == null
                ? new LinkedHashMap<>(existingAttributes) : new LinkedHashMap<>(replacementAttributes);
        if (persistStructure) attributes.put("unitSystem", toUnitSystem(product));
        if (unitPricingSchemaVersion == 1) {
            synchronizeBaseSalePrice(attributes, product.baseUnit(), entity.getPrixVente());
        } else {
            preserveLegacyUnitPricing(existingAttributes, attributes);
        }
        if (replacementAttributes != null || persistStructure) {
            entity.setAttributs(writeAttributes(attributes));
        }
    }

    public String writeAttributes(Map<String, Object> attributes) {
        if (attributes == null || attributes.isEmpty()) return "{}";
        attributes.putIfAbsent("_schemaVersion", "V1");
        try {
            return objectMapper.writeValueAsString(attributes);
        } catch (Exception exception) {
            throw new IllegalStateException("Impossible de serialiser les attributs produit", exception);
        }
    }

    private Map<String, Object> toUnitSystem(Product product) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("baseUnit", product.baseUnit().code());
        List<Map<String, Object>> rules = new ArrayList<>();
        for (PackagingRelation relation : product.packaging().relations()) {
            Map<String, Object> rule = new LinkedHashMap<>();
            rule.put("fromUnit", relation.parent().code());
            rule.put("toUnit", relation.child().code());
            rule.put("factor", relation.factor());
            rules.add(rule);
        }
        result.put("rules", rules);
        return result;
    }

    private void synchronizeBaseSalePrice(Map<String, Object> attributes, Unit baseUnit, BigDecimal baseSalePrice) {
        Map<String, Object> unitPricing = copyMap(attributes.get("unitPricing"));
        if (unitPricing.isEmpty()) unitPricing = copyMap(attributes.get("unitPrices"));
        Map<String, Object> sales = new LinkedHashMap<>();
        for (String key : List.of("vente", "sale", "sales")) {
            Object raw = unitPricing.get(key);
            if (raw instanceof Map<?, ?> values) values.forEach((unit, value) -> sales.put(String.valueOf(unit), value));
        }
        String base = UnitNormalizer.normalize(baseUnit.code());
        sales.keySet().removeIf(code -> UnitNormalizer.normalize(code).equals(base));
        if (baseSalePrice != null) sales.put(base, baseSalePrice);
        unitPricing.remove("sale");
        unitPricing.remove("sales");
        if (sales.isEmpty()) unitPricing.remove("vente"); else unitPricing.put("vente", sales);
        if (unitPricing.isEmpty()) attributes.remove("unitPricing"); else attributes.put("unitPricing", unitPricing);
        attributes.remove("unitPrices");
    }

    private void preserveLegacyUnitPricing(Map<String, Object> existing, Map<String, Object> replacement) {
        for (String key : List.of("unitPricing", "unitPrices")) {
            if (existing.containsKey(key)) replacement.put(key, existing.get(key));
            else replacement.remove(key);
        }
    }

    private int unitPricingSchemaVersion(ProductJpa entity) {
        Integer version = entity.getUnitPricingSchemaVersion();
        int resolved = version == null ? 1 : version;
        if (resolved != 1 && resolved != 2) {
            throw new IllegalStateException("Unsupported unit pricing schema version: " + resolved);
        }
        return resolved;
    }

    private Map<String, Object> copyMap(Object value) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (value instanceof Map<?, ?> map) map.forEach((key, entry) -> result.put(String.valueOf(key), entry));
        return result;
    }
}
