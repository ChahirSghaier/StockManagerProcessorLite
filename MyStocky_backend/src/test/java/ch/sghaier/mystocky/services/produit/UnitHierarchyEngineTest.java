package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.produit.StockAvailabilityResponse;
import ch.sghaier.mystocky.dto.produit.UpdateProductUnitHierarchyRequest;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UnitHierarchyEngineTest {

    private UnitHierarchyEngine engine;
    private CommercialUnitSemanticsService semanticsService;
    private StockInfoAggregator stockInfoAggregator;
    private final com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();

    @BeforeEach
    void setUp() {
        StockUnitConverter stockUnitConverter = new StockUnitConverter();
        stockInfoAggregator = mock(StockInfoAggregator.class);
        ProductJsonParser productJsonParser = new ProductJsonParser(mapper, stockInfoAggregator);
        semanticsService = new CommercialUnitSemanticsService(stockUnitConverter, productJsonParser);
        engine = new UnitHierarchyEngine(stockUnitConverter, semanticsService, productJsonParser);
    }

    @Test
    void convertToStockUnitShouldConvertCartonsToPieces() throws Exception {
        ProductJpa jpa = buildJpaWithHierarchy("p-1", new BigDecimal("500"));

        UnitHierarchyEngine.ConversionResult result = engine.convertToStockUnit(
                jpa,
                new BigDecimal("6"),
                "carton"
        );

        assertNotNull(result);
        assertEquals("carton", result.requestedUnit());
        assertEquals(new BigDecimal("6"), result.requestedQuantity());
        assertEquals("piece", result.stockUnit());
        assertEquals(0, new BigDecimal("144").compareTo(result.convertedQuantity()));
        assertTrue(result.equivalenceLabel().contains("144"));
    }

    @Test
    void computeStockAvailabilityShouldExposeAllUnitViews() throws Exception {
        ProductJpa jpa = buildJpaWithHierarchy("p-2", new BigDecimal("500"));

        StockAvailabilityResponse availability = engine.computeStockAvailability(jpa, null);

        assertEquals("piece", availability.getBaseUnit());
        assertEquals(0, new BigDecimal("500").compareTo(availability.getQuantityInBase()));
        assertNotNull(availability.getViews());
        assertTrue(availability.getViews().size() >= 3);

        BigDecimal cartonQty = availability.getViews().stream()
                .filter(view -> "carton".equals(view.getUnit()))
                .map(view -> view.getQuantity())
                .findFirst()
                .orElse(BigDecimal.ZERO);
        assertEquals(0, new BigDecimal("20.833").compareTo(cartonQty));

        BigDecimal paletteQty = availability.getViews().stream()
                .filter(view -> "palette".equals(view.getUnit()))
                .map(view -> view.getQuantity())
                .findFirst()
                .orElse(BigDecimal.ZERO);
        assertEquals(0, new BigDecimal("0.521").compareTo(paletteQty));
    }

    @Test
    void applyRequestShouldBuildHierarchyWithIndependentPrices() {
        UpdateProductUnitHierarchyRequest request = UpdateProductUnitHierarchyRequest.builder()
                .baseUnit("piece")
                .rules(List.of(
                        ch.sghaier.mystocky.dto.produit.UnitConversionRuleRequest.builder()
                                .fromUnit("carton")
                                .toUnit("piece")
                                .factor(new BigDecimal("24"))
                                .build(),
                        ch.sghaier.mystocky.dto.produit.UnitConversionRuleRequest.builder()
                                .fromUnit("palette")
                                .toUnit("carton")
                                .factor(new BigDecimal("40"))
                                .build()
                ))
                .salePrices(Map.of(
                        "piece", new BigDecimal("1"),
                        "carton", new BigDecimal("25"),
                        "palette", new BigDecimal("900")
                ))
                .build();

        var hierarchy = engine.applyRequest(request);

        assertEquals("piece", hierarchy.getBaseUnit());
        assertEquals(2, hierarchy.getRules().size());
        assertEquals(new BigDecimal("25"), hierarchy.getSalePrices().get("carton"));
        assertEquals(new BigDecimal("900"), hierarchy.getSalePrices().get("palette"));
    }

    @Test
    void hierarchyResponseUsesPrixVenteForTheBaseUnitWhenStoredUnitPriceConflicts() throws Exception {
        ProductJpa jpa = buildJpaWithHierarchy("p-base-price", BigDecimal.ZERO);
        jpa.setPrixVente(new BigDecimal("3.25"));

        var response = engine.toResponse(jpa);

        assertEquals(new BigDecimal("3.25"), response.getSalePrices().get("piece"));
        assertEquals(new BigDecimal("23"), response.getSalePrices().get("carton"));
        assertEquals(new BigDecimal("3.25"), engine.resolvePriceForUnit(
                jpa, "piece", CommercialUnitSemanticsService.PricingMode.VENTE));
        assertEquals(new BigDecimal("3.250"), semanticsService.buildReferencePrices(
                jpa, CommercialUnitSemanticsService.PricingMode.VENTE).stream()
                .filter(reference -> "piece".equals(reference.getUnit()))
                .findFirst().orElseThrow().getAmount());
    }

    @Test
    void hierarchyResponsePreservesZeroAsAConfiguredBaseSalePrice() throws Exception {
        ProductJpa jpa = buildJpaWithHierarchy("p-zero-base-price", BigDecimal.ZERO);
        jpa.setPrixVente(BigDecimal.ZERO);

        var response = engine.toResponse(jpa);

        assertEquals(BigDecimal.ZERO, response.getSalePrices().get("piece"));
    }

    @Test
    void hierarchyResponseDoesNotReuseStoredBasePriceWhenPrixVenteIsAbsent() throws Exception {
        ProductJpa jpa = buildJpaWithHierarchy("p-absent-base-price", BigDecimal.ZERO);

        var response = engine.toResponse(jpa);

        assertTrue(!response.getSalePrices().containsKey("piece"));
    }

    private ProductJpa buildJpaWithHierarchy(String id, BigDecimal stockQty) throws Exception {
        ProductJpa jpa = new ProductJpa();
        jpa.setId(id);
        jpa.setSku("SKU-" + id);
        jpa.setNom("Coca Cola");
        jpa.setBaseUnit("piece");

        Map<String, StockInfo> stockMap = new LinkedHashMap<>();
        stockMap.put("piece", StockInfo.builder()
                .unite("piece")
                .quantiteActuelle(stockQty)
                .build());
        when(stockInfoAggregator.buildStockForProduct(jpa)).thenReturn(stockMap);
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of(
                "baseUnit", "piece",
                "rules", List.of(
                        Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                        Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 40)
                )
        ));
        attributs.put("unitPricing", Map.of(
                "vente", Map.of(
                        "piece", "1",
                        "carton", "23",
                        "palette", "850"
                )
        ));
        jpa.setAttributs(mapper.writeValueAsString(attributs));
        return jpa;
    }
}
