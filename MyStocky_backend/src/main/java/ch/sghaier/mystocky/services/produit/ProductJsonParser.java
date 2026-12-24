package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.entities.stock.ProductSchemaVersion;
import ch.sghaier.mystocky.entities.stock.ProductUnitHierarchy;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
@RequiredArgsConstructor
@ReadDomain(ReadDomainType.COMPATIBILITY)
public class ProductJsonParser {

    private static final TypeReference<Map<String, StockInfo>> STOCK_TYPE = new TypeReference<>() {};
    private static final TypeReference<Map<String, Object>> ATTRIBUTS_TYPE = new TypeReference<>() {};

    private final ObjectMapper objectMapper;
    private final StockInfoAggregator stockInfoAggregator;

    public Map<String, StockInfo> parseStock(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) {
            return new LinkedHashMap<>();
        }
        try {
            Map<String, StockInfo> parsed = objectMapper.readValue(json, STOCK_TYPE);
            return parsed != null ? new LinkedHashMap<>(parsed) : new LinkedHashMap<>();
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    public Map<String, StockInfo> parseStock(ProductJpa jpa) {
        return stockInfoAggregator.buildStockForProduct(jpa);
    }

    public String writeStock(Map<String, StockInfo> stock) {
        if (stock == null || stock.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(stock);
        } catch (Exception e) {
            return null;
        }
    }

    public Map<String, Object> parseAttributs(String json) {
        if (json == null || json.isBlank() || "{}".equals(json)) {
            return new LinkedHashMap<>();
        }
        try {
            Map<String, Object> parsed = objectMapper.readValue(json, ATTRIBUTS_TYPE);
            if (parsed == null) {
                return new LinkedHashMap<>();
            }
            
            // Contract Gatekeeper: Detect version, assume V1 if missing
            String versionStr = (String) parsed.getOrDefault("_schemaVersion", ProductSchemaVersion.V1.name());
            ProductSchemaVersion version;
            try {
                version = ProductSchemaVersion.valueOf(versionStr);
            } catch (IllegalArgumentException e) {
                version = ProductSchemaVersion.V1; // Lenient fallback
            }
            
            // Migration logic placeholder: 
            // if (version == ProductSchemaVersion.V1) { ... upgrade to V2 ... }

            return new LinkedHashMap<>(parsed);
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    public Map<String, Object> parseAttributs(ProductJpa jpa) {
        return parseAttributs(jpa != null ? jpa.getAttributs() : null);
    }

    public ProductUnitHierarchy parseUnitSystem(ProductJpa jpa) {
        Map<String, Object> attributs = parseAttributs(jpa);
        return ProductUnitHierarchy.fromProductAttributes(attributs);
    }

    public String writeAttributs(Map<String, Object> attributs) {
        if (attributs == null || attributs.isEmpty()) {
            return null;
        }
        try {
            Map<String, Object> safeAttributs = new LinkedHashMap<>(attributs);
            safeAttributs.putIfAbsent("_schemaVersion", ProductSchemaVersion.V1.name());
            return objectMapper.writeValueAsString(safeAttributs);
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    public String parseBaseUnit(Map<String, Object> attributs) {
        if (attributs == null) return null;
        Object rawUnitSystem = attributs.get("unitSystem");
        if (rawUnitSystem instanceof Map<?, ?> unitSystemMap) {
            Object rawBase = unitSystemMap.get("baseUnit");
            if (rawBase instanceof String) return (String) rawBase;
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    public boolean hasUnitSystem(Map<String, Object> attributs) {
        return attributs != null && attributs.get("unitSystem") instanceof Map;
    }
}
