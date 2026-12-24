package ch.sghaier.mystocky.inventory.application.adjustment;

import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentBalancePort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentLocationPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentProductPort;
import ch.sghaier.mystocky.inventory.api.InventoryAdjustmentStockPort;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryAdjustmentUseCaseTest {
    @Mock private InventoryAdjustmentProductPort products;
    @Mock private InventoryAdjustmentBalancePort balances;
    @Mock private InventoryAdjustmentLocationPort locations;
    @Mock private InventoryAdjustmentStockPort stock;

    @Test
    void lowerCountWritesOneAdjustmentOutAndPreservesResponseVariance() {
        when(products.requireProduct("p1"))
                .thenReturn(new InventoryAdjustmentProductPort.AdjustmentProduct("p1", "SKU-1", "piece"));
        when(balances.currentQuantity("p1", "STORE-A", "piece")).thenReturn(new BigDecimal("10"));

        InventoryAdjustmentResult result = useCase().execute(command("p1", "6", "count-1"));

        assertEquals(new BigDecimal("-4"), result.lines().get(0).difference());
        assertEquals("MISSING", result.lines().get(0).adjustmentType());
        var movement = org.mockito.ArgumentCaptor.forClass(InventoryAdjustmentStockPort.AdjustmentMovement.class);
        verify(stock).write(movement.capture());
        assertEquals(new BigDecimal("4"), movement.getValue().quantity());
        assertEquals("count-1-p1", movement.getValue().idempotencyKey());
        assertEquals(false, movement.getValue().increase());
    }

    @Test
    void higherCountWritesAdjustmentIn() {
        when(products.requireProduct("p1"))
                .thenReturn(new InventoryAdjustmentProductPort.AdjustmentProduct("p1", "SKU-1", "piece"));
        when(balances.currentQuantity("p1", "STORE-A", "piece")).thenReturn(new BigDecimal("5"));

        InventoryAdjustmentResult result = useCase().execute(command("p1", "8", "count-2"));

        assertEquals(new BigDecimal("3"), result.lines().get(0).difference());
        assertEquals("SURPLUS", result.lines().get(0).adjustmentType());
        verify(stock).write(any());
    }

    @Test
    void equalCountDoesNotWriteStock() {
        when(products.requireProduct("p1"))
                .thenReturn(new InventoryAdjustmentProductPort.AdjustmentProduct("p1", "SKU-1", "piece"));
        when(balances.currentQuantity("p1", "STORE-A", "piece")).thenReturn(new BigDecimal("8"));

        InventoryAdjustmentResult result = useCase().execute(command("p1", "8", "count-3"));

        assertEquals(BigDecimal.ZERO, result.lines().get(0).difference());
        assertEquals("NONE", result.lines().get(0).adjustmentType());
        verify(stock, never()).write(any());
    }

    @Test
    void missingBalanceIsZeroAndNegativeCountIsRejected() {
        when(products.requireProduct("p1"))
                .thenReturn(new InventoryAdjustmentProductPort.AdjustmentProduct("p1", "SKU-1", "piece"));
        when(balances.currentQuantity("p1", "STORE-A", "piece")).thenReturn(null);
        InventoryAdjustmentResult result = useCase().execute(command("p1", "2", null));
        assertEquals(BigDecimal.ZERO, result.lines().get(0).expectedQuantity());

        assertThrows(IllegalArgumentException.class, () -> useCase().execute(command("p1", "-1", null)));
    }

    @Test
    void invalidLocationAndEmptyItemsAreRejectedBeforeWrites() {
        assertThrows(IllegalArgumentException.class,
                () -> useCase().execute(new InventoryAdjustmentCommand(null, null, List.of())));
        assertThrows(IllegalArgumentException.class,
                () -> useCase().execute(new InventoryAdjustmentCommand("STORE-A", null, List.of())));
        verify(stock, never()).write(any());
    }

    @Test
    void unknownLocationIsRejectedByExistingLocationGuard() {
        doThrow(new IllegalArgumentException("Unknown location"))
                .when(locations).requireKnownLocation("UNKNOWN");

        assertThrows(IllegalArgumentException.class, () -> useCase().execute(
                new InventoryAdjustmentCommand("UNKNOWN", null,
                        List.of(new InventoryAdjustmentCommand.Item("p1", BigDecimal.ONE)))));

        verify(products, never()).requireProduct(anyString());
        verify(stock, never()).write(any());
    }

    private InventoryAdjustmentUseCase useCase() {
        return new InventoryAdjustmentUseCase(products, balances, locations, stock);
    }

    private static InventoryAdjustmentCommand command(String productId, String counted, String key) {
        return new InventoryAdjustmentCommand("STORE-A", key,
                List.of(new InventoryAdjustmentCommand.Item(productId, new BigDecimal(counted))));
    }
}
