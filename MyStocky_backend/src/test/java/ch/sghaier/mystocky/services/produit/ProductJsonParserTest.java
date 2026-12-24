package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.ProductSchemaVersion;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ProductJsonParserTest {

    private ProductJsonParser parser;

    @BeforeEach
    void setUp() {
        parser = new ProductJsonParser(new ObjectMapper(), Mockito.mock(StockInfoAggregator.class));
    }

    @Test
    @DisplayName("Write injects _schemaVersion V1 if absent")
    void writeInjectsSchemaVersion() {
        Map<String, Object> input = new HashMap<>();
        input.put("unitSystem", Map.of("baseUnit", "carton"));

        String json = parser.writeAttributs(input);

        assertNotNull(json);
        assertTrue(json.contains("\"_schemaVersion\":\"V1\""));
        assertTrue(json.contains("\"baseUnit\":\"carton\""));
    }

    @Test
    @DisplayName("Write preserves existing _schemaVersion if present")
    void writePreservesExistingVersion() {
        Map<String, Object> input = new HashMap<>();
        input.put("_schemaVersion", "V2");
        input.put("feature", "new");

        String json = parser.writeAttributs(input);

        assertTrue(json.contains("\"_schemaVersion\":\"V2\""));
        assertFalse(json.contains("\"V1\""));
    }

    @Test
    @DisplayName("Read assumes V1 if missing (lenient fallback)")
    void readAssumesV1IfMissing() {
        String legacyJson = "{\"unitSystem\":{\"baseUnit\":\"palette\"}}";
        Map<String, Object> parsed = parser.parseAttributs(legacyJson);

        assertNotNull(parsed);
        assertEquals("palette", ((Map<?,?>) parsed.get("unitSystem")).get("baseUnit"));
        // Notice: _schemaVersion is NOT present in the map itself if it wasn't in the JSON,
        // which is expected because we are lenient and don't mutate on read.
        assertFalse(parsed.containsKey("_schemaVersion"));
    }

    @Test
    @DisplayName("Read successfully extracts existing _schemaVersion")
    void readExtractsExistingVersion() {
        String json = "{\"_schemaVersion\":\"V1\",\"data\":\"test\"}";
        Map<String, Object> parsed = parser.parseAttributs(json);

        assertEquals("V1", parsed.get("_schemaVersion"));
        assertEquals("test", parsed.get("data"));
    }
}
