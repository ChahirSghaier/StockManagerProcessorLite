package ch.sghaier.mystocky.product.internal.jpa;

import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

class JpaProductAdapterUnitStateTest {
    @Test
    void checksForAnyBalanceRowWithoutFilteringByQuantityOrReservations() {
        JpaProductRepository products = mock(JpaProductRepository.class);
        JpaCategoryRepository categories = mock(JpaCategoryRepository.class);
        JpaStockBalanceRepository balances = mock(JpaStockBalanceRepository.class);
        JpaStockMovementRepository movements = mock(JpaStockMovementRepository.class);
        ProductJpaMapper mapper = mock(ProductJpaMapper.class);
        ProductJsonParser stockParser = mock(ProductJsonParser.class);
        JpaProductAdapter adapter = new JpaProductAdapter(
                products, categories, balances, movements, mapper, stockParser);
        ProductId productId = new ProductId("PRD-1");
        when(balances.existsByProduct_Id(productId.value())).thenReturn(true);

        assertTrue(adapter.hasStockBalance(productId));

        verify(balances).existsByProduct_Id(productId.value());
        verify(balances, never()).findByProduct_Id(productId.value());
    }
}
