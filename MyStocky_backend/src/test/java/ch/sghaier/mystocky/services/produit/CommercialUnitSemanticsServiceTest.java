package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.produit.CommercialUnitPriceResponse;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.mock;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class CommercialUnitSemanticsServiceTest {

    private final CommercialUnitSemanticsService service =
            new CommercialUnitSemanticsService(new StockUnitConverter(),
                    new ProductJsonParser(new com.fasterxml.jackson.databind.ObjectMapper(), mock(StockInfoAggregator.class)));

    @Test
    void shouldBuildReferencePricesAndSemanticDisplayForCompositeProduct() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("prod-semantic");
        jpa.setNom("Produit compose");
        jpa.setPrixAchat(new BigDecimal("2.500"));
        jpa.setPrixVente(new BigDecimal("4.000"));

        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of(
                "baseUnit", "piece",
                "rules", List.of(
                        Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                        Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                )
        ));
        attributs.put("unitPricing", Map.of(
                "sale", Map.of(
                        "carton", "90.000",
                        "palette", "4300.000"
                )
        ));
        try {
            jpa.setAttributs(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(attributs));
        } catch (Exception e) {
            jpa.setAttributs("{}");
        }

        List<CommercialUnitPriceResponse> achatRefs =
                service.buildReferencePrices(jpa, CommercialUnitSemanticsService.PricingMode.ACHAT);
        List<CommercialUnitPriceResponse> venteRefs =
                service.buildReferencePrices(jpa, CommercialUnitSemanticsService.PricingMode.VENTE);

        assertEquals(3, achatRefs.size());
        assertEquals("piece", achatRefs.get(0).getUnit());
        assertEquals(new BigDecimal("2.500"), achatRefs.get(0).getAmount());
        assertEquals("carton", achatRefs.get(1).getUnit());
        assertEquals(new BigDecimal("60.000"), achatRefs.get(1).getAmount());
        assertEquals("palette", achatRefs.get(2).getUnit());
        assertEquals(new BigDecimal("3000.000"), achatRefs.get(2).getAmount());

        assertEquals(3, venteRefs.size());
        assertEquals(new BigDecimal("4.000"), venteRefs.get(0).getAmount());
        assertEquals(new BigDecimal("90.000"), venteRefs.get(1).getAmount());
        assertEquals(new BigDecimal("4300.000"), venteRefs.get(2).getAmount());

        CommercialUnitSemanticsService.LineSemantic line =
                service.describeLine(jpa, 9d, "carton", new BigDecimal("90.000"));

        assertNotNull(line);
        assertEquals("piece", line.baseUnit());
        assertEquals(new BigDecimal("216.000"), line.totalBaseQuantity());
        assertEquals(new BigDecimal("3.750"), line.baseUnitPrice());
        assertEquals("9 carton = 216 piece", line.equivalenceLabel());

        assertEquals("9 carton(s)", service.buildQuantityDisplay(jpa, new BigDecimal("216"), "piece"));
        assertEquals(
                List.of(
                        "1 carton = 24 piece",
                        "1 palette = 1200 piece",
                        "1 palette = 50 carton"
                ),
                service.buildConditioningSummary(jpa)
        );
    }

    @Test
    void shouldNotInventIdentityConversionForUnconfiguredUnit() {
        ProductJpa jpa = new ProductJpa();
        jpa.setId("product-without-hierarchy");
        jpa.setBaseUnit("piece");
        jpa.setUnitSystem("piece");

        CommercialUnitSemanticsService.LineSemantic semantic =
                service.describeLine(jpa, 2d, "carton", new BigDecimal("12.000"));

        assertNull(semantic);
    }
}
