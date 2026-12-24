package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductUnitMigrationServiceTest {
    @Mock private JpaProductRepository products;
    @Mock private JpaProductUnitRepository productUnits;

    @Test
    void currentlyCreatesOnlyTheBaseUnitForAProductWithHierarchyRules() throws Exception {
        ProductJpa product = new ProductJpa();
        product.setId("P-LEGACY");
        product.setSku("SKU-LEGACY");
        product.setBaseUnit("piece");
        product.setAttributs(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24
                        ))
                )
        )));
        when(products.findAll()).thenReturn(List.of(product));
        when(productUnits.findByProduct_Id("P-LEGACY")).thenReturn(List.of());

        new ProductUnitMigrationService(products, productUnits).migrateMissingProductUnits();

        ArgumentCaptor<ProductUnitJpa> saved = ArgumentCaptor.forClass(ProductUnitJpa.class);
        verify(productUnits).save(saved.capture());
        assertEquals("piece", saved.getValue().getUnitName());
        assertEquals("P-LEGACY", saved.getValue().getProductId());
    }
}
