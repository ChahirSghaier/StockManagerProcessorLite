package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockLocationGuardTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    private StockLocationGuard guard;

    @BeforeEach
    void setUp() {
        guard = new StockLocationGuard(stockLocationRepository);
    }

    @Test
    void shouldAcceptKnownLocation() {
        when(stockLocationRepository.existsByCode("MAGASIN")).thenReturn(true);
        assertDoesNotThrow(() -> guard.requireKnownLocation("MAGASIN"));
    }

    @Test
    void shouldRejectUnknownLocation() {
        when(stockLocationRepository.existsByCode("ENTREPOT_A")).thenReturn(false);
        assertThrows(IllegalArgumentException.class, () -> guard.requireKnownLocation("ENTREPOT_A"));
    }

    @Test
    void shouldIgnoreBlankOrNullLocationWithoutQuerying() {
        assertDoesNotThrow(() -> guard.requireKnownLocation("  "));
        assertDoesNotThrow(() -> guard.requireKnownLocation(null));
        verify(stockLocationRepository, never()).existsByCode(anyString());
    }
}