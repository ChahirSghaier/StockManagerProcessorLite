package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.exception.NotFoundException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StockUnitConverterTest {

    private final StockUnitConverter converter = new StockUnitConverter();

    @Test
    void shouldConvertCartonToPieceWithCompositeRules() {
        ProductJpa jpa = jpaWithStock("p-1", "piece", new BigDecimal("240"));
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                        )
                )
        )));

        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "carton");

        BigDecimal converted = resolved.convert(new BigDecimal("2"));

        assertEquals("piece", resolved.resolvedUnit());
        assertEquals(0, converted.compareTo(new BigDecimal("48.000000")));
    }

    @Test
    void shouldComposeProductSpecificFactorsAcrossSeveralPackagingLevels() {
        ProductJpa jpa = jpaWithStock("p-composed", "piece", BigDecimal.ZERO);
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 18),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 37)
                        )
                )
        )));

        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "palette");

        assertEquals("piece", resolved.resolvedUnit());
        assertEquals(0, resolved.convert(new BigDecimal("3")).compareTo(new BigDecimal("1998.000000")));
    }

    @Test
    void shouldRejectFractionalQuantityForNaturalRequestedUnit() {
        ProductJpa jpa = jpaWithStock("p-2", "piece", new BigDecimal("100"));
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24)
                        )
                )
        )));

        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "carton");

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> resolved.convert(new BigDecimal("0.5"))
        );

        assertTrue(ex.getMessage().contains("valeur entiere requise"));
    }

    @Test
    void shouldRejectNonMultipleConversionToNaturalTargetUnit() {
        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(
                        new ProductStockView("p-3", java.util.Set.of("carton"), "piece",
                                List.of(new ProductStockView.UnitRule("carton", "piece", new BigDecimal("24")))),
                        "piece");

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> resolved.convert(BigDecimal.ONE)
        );

        assertTrue(ex.getMessage().contains("multiple entier requis"));
    }

    @Test
    void shouldAllowMetricConversionWithDecimalResult() {
        ProductJpa jpa = jpaWithStock("p-4", "kg", new BigDecimal("8"));
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "kg",
                        "rules", List.of(
                                Map.of("fromUnit", "g", "toUnit", "kg", "factor", 0.001),
                                Map.of("fromUnit", "mg", "toUnit", "g", "factor", 0.001)
                        )
                )
        )));

        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "mg");

        BigDecimal converted = resolved.convert(new BigDecimal("500000"));

        assertNotNull(converted);
        assertEquals("kg", resolved.resolvedUnit());
        assertEquals(0, converted.compareTo(new BigDecimal("0.500000")));
    }

    @Test
    void t8ShouldRejectUnresolvedUnitAtRuntime() {
        ProductJpa jpa = jpaWithStock("p-t8", "piece", new BigDecimal("100"));
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 20)
                        )
                )
        )));

        assertThrows(IllegalStateException.class,
                () -> converter.resolveToExistingStockUnitOrThrow(
                        ProductStockView.fromProductJpa(jpa), "carton"));
    }

    @Test
    void shouldConvertAProductSpecificFractionalMetricQuantityAtSixDecimalPlaces() {
        ProductJpa jpa = jpaWithStock("p-precision", "mg", BigDecimal.ZERO);
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "mg",
                        "rules", List.of(
                                Map.of("fromUnit", "kg", "toUnit", "g", "factor", 1000),
                                Map.of("fromUnit", "g", "toUnit", "mg", "factor", 1000)
                        )
                )
        )));

        StockUnitConverter.ResolvedStockUnit resolved = converter
                .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), "kg");

        assertEquals(0, resolved.convert(new BigDecimal("0.000001"))
                .compareTo(new BigDecimal("1.000000")));
    }

    @Test
    void shouldNotResolveAUnitOutsideTheConfiguredProductHierarchy() {
        ProductJpa jpa = jpaWithStock("p-incompatible", "kg", BigDecimal.ZERO);
        jpa.setAttributs(toJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "kg",
                        "rules", List.of(Map.of("fromUnit", "g", "toUnit", "kg", "factor", 0.001))
                )
        )));

        assertThrows(NotFoundException.class,
                () -> converter.resolveToExistingStockUnitOrThrow(
                        ProductStockView.fromProductJpa(jpa), "piece"));
    }

    private ProductJpa jpaWithStock(String id, String unite, BigDecimal quantite) {
        ProductJpa jpa = new ProductJpa();
        jpa.setId(id);
        jpa.setSku("SKU-" + id);
        jpa.setActif(true);
        jpa.setBaseUnit(unite);
        return jpa;
    }

    private String toJson(Object value) {
        try { return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value); }
        catch (Exception e) { return "{}"; }
    }
}
