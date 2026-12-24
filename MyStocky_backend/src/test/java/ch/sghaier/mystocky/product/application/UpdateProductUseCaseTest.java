package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.product.api.ProductAuditPort;
import ch.sghaier.mystocky.product.api.ProductCategoryPort;
import ch.sghaier.mystocky.product.api.ProductRepositoryPort;
import ch.sghaier.mystocky.product.api.ProductUnitStatePort;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.ProductStatus;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UpdateProductUseCaseTest {
    private static final ProductId PRODUCT_ID = new ProductId("PRD-1");

    @Mock private ProductRepositoryPort products;
    @Mock private ProductPricingPort pricing;
    @Mock private ProductCategoryPort categories;
    @Mock private ProductUnitStatePort unitState;
    @Mock private ProductAuditPort audit;

    private UpdateProductUseCase useCase;
    private Product product;

    @BeforeEach
    void setUp() {
        useCase = new UpdateProductUseCase(products, pricing, categories, unitState, audit);
        Unit base = new Unit("piece");
        Packaging packaging = Packaging.empty();
        product = new Product(PRODUCT_ID,
                new ProductIdentity("SKU-1", "Product", null, "CAT-1", null),
                new ProductStatus(true, "EN_STOCK"), base, UnitHierarchy.from(base, packaging), packaging);
        when(products.findById(PRODUCT_ID)).thenReturn(Optional.of(product));
        when(products.findAttributes(PRODUCT_ID)).thenReturn(Map.of());
    }

    @Test
    void rejectsBaseUnitChangeWhenAnyBalanceRowExistsAndLocksBeforeCheckingHistory() {
        when(unitState.hasStockBalance(PRODUCT_ID)).thenReturn(true);

        Map<String, Object> attributes = Map.of("unitSystem", Map.of("baseUnit", "kg", "rules", List.of()));
        UpdateProductCommand command = new UpdateProductCommand(PRODUCT_ID, null, attributes, null, null, "user-1");

        assertThrows(IllegalStateException.class, () -> useCase.execute(command));

        InOrder order = inOrder(products, unitState);
        order.verify(products).lockForUnitChange(PRODUCT_ID);
        order.verify(products).findById(PRODUCT_ID);
        order.verify(unitState).hasStockBalance(PRODUCT_ID);
        verify(products, never()).save(any(), anyString(), any(), anyBoolean());
        verifyNoInteractions(pricing, audit);
    }

    @Test
    void rejectsBaseUnitChangeWhenMovementExistsWithoutBalance() {
        when(unitState.hasStockBalance(PRODUCT_ID)).thenReturn(false);
        when(unitState.hasStockMovements(PRODUCT_ID)).thenReturn(true);

        Map<String, Object> attributes = Map.of("unitSystem", Map.of("baseUnit", "kg", "rules", List.of()));
        UpdateProductCommand command = new UpdateProductCommand(PRODUCT_ID, null, attributes, null, null, "user-1");

        assertThrows(IllegalStateException.class, () -> useCase.execute(command));

        verify(products, never()).save(any(), anyString(), any(), anyBoolean());
    }
}
