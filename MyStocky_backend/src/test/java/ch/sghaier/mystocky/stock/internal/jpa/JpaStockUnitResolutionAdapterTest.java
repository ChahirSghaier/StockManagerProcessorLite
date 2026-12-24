package ch.sghaier.mystocky.stock.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort.ResolvedQuantity;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.services.produit.StockUnitConverter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JpaStockUnitResolutionAdapterTest {
    @Mock private JpaProductRepository products;

    private JpaStockUnitResolutionAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new JpaStockUnitResolutionAdapter(products, new StockUnitConverter());
    }

    @Test
    void rejectsAnUnknownUnitInsteadOfFallingBackToIdentityResolution() {
        ProductJpa product = productWithHierarchy("piece", "carton", 24);
        when(products.findById("P-UNKNOWN")).thenReturn(Optional.of(product));

        assertThrows(NotFoundException.class, () -> adapter.resolve("P-UNKNOWN", "crate", 2.0));
    }

    @Test
    void resolvesAConfiguredParentUnitIntoTheBaseStockUnit() {
        ProductJpa product = productWithHierarchy("piece", "carton", 24);
        when(products.findById("P-CARTON")).thenReturn(Optional.of(product));

        ResolvedQuantity result = adapter.resolve("P-CARTON", "carton", 2.0);

        assertEquals(new ResolvedQuantity("piece", 48.0, true), result);
    }

    @Test
    void keepsBaseUnitIdentityForHistoricalProductWithoutHierarchyRules() {
        ProductJpa product = new ProductJpa();
        product.setId("P-HISTORICAL");
        product.setBaseUnit("piece");
        when(products.findById("P-HISTORICAL")).thenReturn(Optional.of(product));

        ResolvedQuantity result = adapter.resolve("P-HISTORICAL", "pcs", 3.0);

        assertEquals(new ResolvedQuantity("piece", 3.0, false), result);
    }

    @Test
    void rejectsConflictingLegacyUnitSystemInsteadOfGivingItPriority() {
        ProductJpa product = productWithHierarchy("piece", "carton", 24);
        product.setUnitSystem("carton");
        when(products.findById("P-CONFLICT")).thenReturn(Optional.of(product));
        product.setId("P-CONFLICT");

        IllegalStateException exception = assertThrows(IllegalStateException.class,
                () -> adapter.resolve("P-CONFLICT", "carton", 1.0));

        org.junit.jupiter.api.Assertions.assertTrue(exception.getMessage().contains("products.unit_system"));
    }

    @Test
    void rejectsMissingCanonicalBaseEvenWhenTheProjectionIsPresent() {
        ProductJpa product = new ProductJpa();
        product.setId("P-INCOMPLETE");
        product.setBaseUnit("piece");
        product.setAttributs("{\"unitSystem\":{\"rules\":[]}}");
        when(products.findById("P-INCOMPLETE")).thenReturn(Optional.of(product));

        IllegalStateException exception = assertThrows(IllegalStateException.class,
                () -> adapter.resolve("P-INCOMPLETE", "piece", 1.0));

        org.junit.jupiter.api.Assertions.assertTrue(exception.getMessage().contains("baseUnit est absent"));
    }

    private ProductJpa productWithHierarchy(String baseUnit, String parentUnit, int factor) {
        ProductJpa product = new ProductJpa();
        product.setId("P-TEST");
        product.setBaseUnit(baseUnit);
        product.setAttributs(writeJson(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", baseUnit,
                        "rules", List.of(Map.of(
                                "fromUnit", parentUnit,
                                "toUnit", baseUnit,
                                "factor", new BigDecimal(factor)
                        ))
                )
        )));
        return product;
    }

    private String writeJson(Object value) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
