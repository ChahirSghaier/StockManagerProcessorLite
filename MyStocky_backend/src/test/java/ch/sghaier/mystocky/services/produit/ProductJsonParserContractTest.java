package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ProductJsonParserContractTest {

    private ProductJsonParser parser;
    private StockInfoAggregator aggregator;

    @BeforeEach
    void setUp() {
        aggregator = mock(StockInfoAggregator.class);
        when(aggregator.buildStockForProduct(any(ProductJpa.class))).thenReturn(new LinkedHashMap<>());
        parser = new ProductJsonParser(new ObjectMapper(), aggregator);
    }

    // ── Stock contracts ──

    @Test
    void stockRoundtrip() {
        Map<String, StockInfo> original = new LinkedHashMap<>();
        original.put("piece", StockInfo.builder().unite("piece").quantiteActuelle(new BigDecimal("10")).build());
        original.put("carton", StockInfo.builder().unite("carton").quantiteActuelle(new BigDecimal("3")).build());

        String json = parser.writeStock(original);
        assertNotNull(json);

        Map<String, StockInfo> result = parser.parseStock(json);
        assertEquals(2, result.size());
        assertEquals(new BigDecimal("10"), result.get("piece").getQuantiteActuelle());
        assertEquals("carton", result.get("carton").getUnite());
    }

    @Test
    void stockEmptyMapReturnsNull() {
        assertNull(parser.writeStock(new LinkedHashMap<>()));
        assertNull(parser.writeStock(null));
    }

    @Test
    void stockParseNullJsonReturnsEmptyMap() {
        Map<String, StockInfo> result = parser.parseStock((String) null);
        assertTrue(result.isEmpty());
    }

    @Test
    void stockParseBlankJsonReturnsEmptyMap() {
        assertTrue(parser.parseStock("").isEmpty());
        assertTrue(parser.parseStock("  ").isEmpty());
    }

    @Test
    void stockParseEmptyObjectJsonReturnsEmptyMap() {
        assertTrue(parser.parseStock("{}").isEmpty());
    }

    @Test
    void stockParseCorruptJsonReturnsEmptyMap() {
        assertTrue(parser.parseStock("{invalid").isEmpty());
        assertTrue(parser.parseStock("not json at all").isEmpty());
    }

    @Test
    void stockParseFromJpa() {
        ProductJpa jpa = new ProductJpa();
        Map<String, StockInfo> expectedStock = new LinkedHashMap<>();
        expectedStock.put("piece", StockInfo.builder().unite("piece").quantiteActuelle(new BigDecimal("5.0")).build());
        when(aggregator.buildStockForProduct(any(ProductJpa.class))).thenReturn(expectedStock);

        Map<String, StockInfo> result = parser.parseStock(jpa);
        assertEquals(1, result.size());
        assertEquals(new BigDecimal("5.0"), result.get("piece").getQuantiteActuelle());
    }

    @Test
    void stockParseFromJpaNullReturnsEmpty() {
        assertTrue(parser.parseStock((ProductJpa) null).isEmpty());
    }

    @Test
    void stockParseFromJpaNoStockJsonReturnsEmpty() {
        assertTrue(parser.parseStock(new ProductJpa()).isEmpty());
    }

    @Test
    void stockWriteThenParsePreservesInsertionOrder() {
        Map<String, StockInfo> stock = new LinkedHashMap<>();
        stock.put("z_unit", StockInfo.builder().unite("z_unit").quantiteActuelle(BigDecimal.ONE).build());
        stock.put("a_unit", StockInfo.builder().unite("a_unit").quantiteActuelle(BigDecimal.TEN).build());

        String json = parser.writeStock(stock);
        Map<String, StockInfo> result = parser.parseStock(json);

        assertEquals(List.of("z_unit", "a_unit"), result.keySet().stream().toList());
    }

    // ── Attributs contracts ──

    @Test
    void attributsRoundtrip() {
        Map<String, Object> original = new LinkedHashMap<>();
        original.put("color", "red");
        original.put("weight", 1.5);
        original.put("unitSystem", Map.of("baseUnit", "piece", "rules", List.of()));

        String json = parser.writeAttributs(original);
        assertNotNull(json);

        Map<String, Object> result = parser.parseAttributs(json);
        assertEquals(4, result.size());
        assertEquals("red", result.get("color"));
        assertTrue(result.get("unitSystem") instanceof Map);
        assertEquals("V1", result.get("_schemaVersion"));
    }

    @Test
    void attributsEmptyMapReturnsNull() {
        assertNull(parser.writeAttributs(new LinkedHashMap<>()));
        assertNull(parser.writeAttributs(null));
    }

    @Test
    void attributsParseNullJsonReturnsEmptyMap() {
        assertTrue(parser.parseAttributs((String) null).isEmpty());
    }

    @Test
    void attributsParseBlankJsonReturnsEmptyMap() {
        assertTrue(parser.parseAttributs("").isEmpty());
        assertTrue(parser.parseAttributs("  ").isEmpty());
    }

    @Test
    void attributsParseEmptyObjectJsonReturnsEmptyMap() {
        assertTrue(parser.parseAttributs("{}").isEmpty());
    }

    @Test
    void attributsParseCorruptJsonReturnsEmptyMap() {
        assertTrue(parser.parseAttributs("{{{broken").isEmpty());
    }

    @Test
    void attributsParseFromJpa() {
        ProductJpa jpa = new ProductJpa();
        jpa.setAttributs("{\"brand\":\"Acme\",\"year\":2024}");

        Map<String, Object> result = parser.parseAttributs(jpa);
        assertEquals(2, result.size());
        assertEquals("Acme", result.get("brand"));
    }

    @Test
    void attributsParseFromJpaNullReturnsEmpty() {
        assertTrue(parser.parseAttributs((ProductJpa) null).isEmpty());
    }

    @Test
    void attributsWriteThenParsePreservesInsertionOrder() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("z_field", "last");
        attributs.put("a_field", "first");

        String json = parser.writeAttributs(attributs);
        Map<String, Object> result = parser.parseAttributs(json);

        assertEquals(List.of("z_field", "a_field", "_schemaVersion"), result.keySet().stream().toList());
    }

    // ── Unit system contracts ──

    @Test
    void parseBaseUnitFromAttributs() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("baseUnit", "piece"));

        assertEquals("piece", parser.parseBaseUnit(attributs));
    }

    @Test
    void parseBaseUnitReturnsNullWhenAbsent() {
        assertNull(parser.parseBaseUnit(new LinkedHashMap<>()));
        assertNull(parser.parseBaseUnit(null));
    }

    @Test
    void parseBaseUnitReturnsNullWhenNoUnitSystem() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("color", "red");
        assertNull(parser.parseBaseUnit(attributs));
    }

    @Test
    void parseBaseUnitReturnsNullWhenBaseUnitMissing() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("rules", List.of()));
        assertNull(parser.parseBaseUnit(attributs));
    }

    @Test
    void hasUnitSystemTrueWhenPresent() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("baseUnit", "kg"));
        assertTrue(parser.hasUnitSystem(attributs));
    }

    @Test
    void hasUnitSystemFalseWhenAbsent() {
        assertFalse(parser.hasUnitSystem(new LinkedHashMap<>()));
        assertFalse(parser.hasUnitSystem(Map.of("color", "red")));
        assertFalse(parser.hasUnitSystem(null));
    }

    @Test
    void hasUnitSystemFalseWhenNotAMap() {
        assertFalse(parser.hasUnitSystem(Map.of("unitSystem", "piece")));
    }

    // ── Contracts with real-world data ──

    @Test
    void stockWithQuantitesParLocalisationRoundtrip() {
        Map<String, StockInfo> stock = new LinkedHashMap<>();
        stock.put("piece", StockInfo.builder()
                .unite("piece")
                .quantiteActuelle(new BigDecimal("100"))
                .quantitesParLocalisation(Map.of("magasin", new BigDecimal("60"), "reserve", new BigDecimal("40")))
                .build());

        String json = parser.writeStock(stock);
        Map<String, StockInfo> result = parser.parseStock(json);

        assertEquals(new BigDecimal("100"), result.get("piece").getQuantiteActuelle());
        assertEquals(new BigDecimal("60"), result.get("piece").getQuantitesParLocalisation().get("magasin"));
    }

    @Test
    void attributsWithUnitSystemAndPricingRoundtrip() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of(
                "baseUnit", "piece",
                "rules", List.of(
                        Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                        Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                )
        ));
        attributs.put("unitPricing", Map.of(
                "carton", Map.of("prixVente", new BigDecimal("48.000"))
        ));

        String json = parser.writeAttributs(attributs);
        Map<String, Object> result = parser.parseAttributs(json);

        assertEquals("piece", parser.parseBaseUnit(result));
        assertTrue(parser.hasUnitSystem(result));
        assertTrue(result.containsKey("unitPricing"));
    }

    @Test
    void nullSafetyJpaWithNullFields() {
        ProductJpa jpa = new ProductJpa();
        jpa.setAttributs(null);

        assertTrue(parser.parseStock(jpa).isEmpty());
        assertTrue(parser.parseAttributs(jpa).isEmpty());
    }

    @Test
    void nullSafetyJpaWithBlankFields() {
        ProductJpa jpa = new ProductJpa();
        jpa.setAttributs(" ");

        assertTrue(parser.parseStock(jpa).isEmpty());
        assertTrue(parser.parseAttributs(jpa).isEmpty());
    }

    @Test
    void stockParseDoesNotThrowOnAnyInput() {
        assertDoesNotThrow(() -> parser.parseStock((String) null));
        assertDoesNotThrow(() -> parser.parseStock(""));
        assertDoesNotThrow(() -> parser.parseStock("{{{"));
        assertDoesNotThrow(() -> parser.parseStock("{\"key\":}"));
        assertDoesNotThrow(() -> parser.parseStock("{}"));
    }

    @Test
    void attributsParseDoesNotThrowOnAnyInput() {
        assertDoesNotThrow(() -> parser.parseAttributs((String) null));
        assertDoesNotThrow(() -> parser.parseAttributs(""));
        assertDoesNotThrow(() -> parser.parseAttributs("{{{"));
        assertDoesNotThrow(() -> parser.parseAttributs("{}"));
    }

    @Test
    void returnedMapsAreMutable() {
        Map<String, StockInfo> stock = parser.parseStock("{\"x\":{\"unite\":\"x\",\"quantiteActuelle\":1.0}}");
        assertDoesNotThrow(() -> stock.put("y", StockInfo.builder().unite("y").build()));

        Map<String, Object> attributs = parser.parseAttributs("{\"a\":1}");
        assertDoesNotThrow(() -> attributs.put("b", 2));
    }
}
