package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class StockWriteServiceTest {

    private static ProductUnitJpa dummyUnit(String productId) {
        ProductUnitJpa u = new ProductUnitJpa();
        ch.sghaier.mystocky.domain.entity.ProductJpa p = new ch.sghaier.mystocky.domain.entity.ProductJpa();
        p.setId(productId);
        u.setProduct(p);
        u.setUnitName("piece");
        u.setCreatedAt(LocalDateTime.now());
        u.setUpdatedAt(LocalDateTime.now());
        return u;
    }

    @Test
    void outMovementShouldApplyNegativeDeltaOnSourceLocation() {
        JpaStockMovementRepository movementRepository = mock(JpaStockMovementRepository.class);
        StockBalanceService balanceService = mock(StockBalanceService.class);
        JpaProductUnitRepository productUnitRepository = mock(JpaProductUnitRepository.class);
        when(movementRepository.findByIdempotencyKey(any())).thenReturn(Optional.empty());
        when(productUnitRepository.findByProduct_Id(any())).thenReturn(List.of(dummyUnit("prod-1")));

        JpaProductRepository productRepository = mock(JpaProductRepository.class);
        when(productRepository.getReferenceById(any())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            ch.sghaier.mystocky.domain.entity.ProductJpa p = new ch.sghaier.mystocky.domain.entity.ProductJpa();
            p.setId(id);
            return p;
        });
        JpaStockLocationRepository stockLocationRepository = mock(JpaStockLocationRepository.class);
        StockWriteService service = new StockWriteService(movementRepository, balanceService, productUnitRepository, productRepository, stockLocationRepository);
        StockMovementCommand movement = StockMovementCommand.builder()
                .id("mvt-1")
                .produitId("prod-1")
                .unite("piece")
                .type(MovementType.OUT)
                .quantite(new BigDecimal("2"))
                .localisationSource("RAYON_A")
                .localisationDestination("RAYON_B")
                .build();

        service.writeStockChange(movement);

        verify(balanceService).applyDelta("prod-1", "RAYON_A", "piece", new BigDecimal("-2"));
        verify(balanceService, never()).applyDelta("prod-1", "RAYON_B", "piece", new BigDecimal("-2"));
        verify(movementRepository).save(any(StockMovementJpa.class));
    }
}

