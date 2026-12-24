package ch.sghaier.mystocky.transfer.application.immediate;

import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferOperationPort;
import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferStockWritePort;
import ch.sghaier.mystocky.transfer.api.immediate.ProductLocationCatalogPort;
import ch.sghaier.mystocky.transfer.api.immediate.StockAvailabilityPort;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferIdentityPolicy;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferMovement;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferOperation;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferProduct;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferRequestLine;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferResult;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ImmediateTransferUseCaseTest {
    @Mock private ImmediateTransferOperationPort operations;
    @Mock private ProductLocationCatalogPort catalog;
    @Mock private StockAvailabilityPort stockAvailability;
    @Mock private ImmediateTransferStockWritePort stockWrites;

    @InjectMocks private ImmediateTransferUseCase useCase;

    @Test
    void transferWritesDistinctOutAndInMovementsForEveryLine() {
        when(operations.findByRequestKey("key-1")).thenReturn(Optional.empty());
        when(catalog.locationExists("SOURCE")).thenReturn(true);
        when(catalog.locationExists("DESTINATION")).thenReturn(true);
        when(catalog.findProduct("p-1"))
                .thenReturn(Optional.of(new ImmediateTransferProduct("p-1", "SKU-1", "Product 1", "piece")));
        when(stockAvailability.currentQuantity("p-1", "SOURCE")).thenReturn(10.0);
        when(stockWrites.write(any())).thenReturn(true);

        ImmediateTransferResult result = useCase.execute(command("key-1",
                line("p-1", "2"), line("p-1", "3")));

        assertNotNull(result.transferId());
        assertEquals("VALIDATED", result.status());
        assertEquals(2, result.items().size());
        ArgumentCaptor<ImmediateTransferMovement> movements = ArgumentCaptor.forClass(ImmediateTransferMovement.class);
        verify(stockWrites, times(4)).write(movements.capture());
        List<ImmediateTransferMovement> written = movements.getAllValues();
        assertEquals(List.of(ImmediateTransferMovement.Direction.OUT, ImmediateTransferMovement.Direction.IN,
                        ImmediateTransferMovement.Direction.OUT, ImmediateTransferMovement.Direction.IN),
                written.stream().map(ImmediateTransferMovement::direction).toList());
        assertEquals(4, written.stream().map(ImmediateTransferMovement::idempotencyKey).distinct().count());
        written.forEach(movement -> assertEquals(result.transferId(), movement.transferId()));

        InOrder writesAfterOperation = inOrder(operations, stockWrites);
        writesAfterOperation.verify(operations).save(any(ImmediateTransferOperation.class));
        writesAfterOperation.verify(stockWrites, times(4)).write(any());
        verify(catalog).validateTransferLocations("SOURCE", "DESTINATION");
    }

    @Test
    void allLinesAreAggregatedAndValidatedBeforeFirstStockWrite() {
        when(operations.findByRequestKey("key-1")).thenReturn(Optional.empty());
        when(catalog.locationExists("SOURCE")).thenReturn(true);
        when(catalog.locationExists("DESTINATION")).thenReturn(true);
        when(catalog.findProduct("p-1"))
                .thenReturn(Optional.of(new ImmediateTransferProduct("p-1", "SKU-1", "Product 1", "piece")));
        when(stockAvailability.currentQuantity("p-1", "SOURCE")).thenReturn(10.0);

        assertThrows(IllegalStateException.class, () -> useCase.execute(command("key-1",
                line("p-1", "8"), line("p-1", "5"))));

        verify(stockAvailability).currentQuantity("p-1", "SOURCE");
        verify(stockWrites, never()).write(any());
        verify(operations, never()).save(any());
    }

    @Test
    void replayWithSameKeyAndContentReturnsExistingResultWithoutMutation() {
        ImmediateTransferResult existing = new ImmediateTransferResult("transfer-existing", "VALIDATED",
                "SOURCE", "DESTINATION", List.of());
        when(operations.findByRequestKey("key-1")).thenReturn(Optional.of(
                new ImmediateTransferOperation("key-1", fingerprint("SOURCE", "DESTINATION", line("p-1", "2")), existing)));

        ImmediateTransferResult replay = useCase.execute(command("key-1", line("p-1", "2")));

        assertEquals(existing, replay);
        verify(stockWrites, never()).write(any());
        verify(catalog, never()).locationExists(any());
    }

    @Test
    void sameKeyWithDifferentContentConflictsBeforeMutation() {
        ImmediateTransferResult existing = new ImmediateTransferResult("transfer-existing", "VALIDATED",
                "SOURCE", "DESTINATION", List.of());
        when(operations.findByRequestKey("key-1")).thenReturn(Optional.of(
                new ImmediateTransferOperation("key-1", fingerprint("SOURCE", "DESTINATION", line("p-1", "2")), existing)));

        assertThrows(RuntimeException.class, () -> useCase.execute(command("key-1", line("p-1", "3"))));

        verify(stockWrites, never()).write(any());
        verify(operations, never()).save(any());
    }

    @Test
    void fingerprintKeepsRequestLineOrderSignificant() {
        ImmediateTransferIdentityPolicy policy = new ImmediateTransferIdentityPolicy();
        List<ImmediateTransferRequestLine> forward = List.of(line("p-1", "2"), line("p-2", "3"));
        List<ImmediateTransferRequestLine> reversed = List.of(line("p-2", "3"), line("p-1", "2"));
        ImmediateTransferResult existing = new ImmediateTransferResult("transfer-existing", "VALIDATED",
                "SOURCE", "DESTINATION", List.of());
        when(operations.findByRequestKey("key-1")).thenReturn(Optional.of(new ImmediateTransferOperation(
                "key-1", policy.fingerprint("SOURCE", "DESTINATION", forward), existing)));

        assertThrows(RuntimeException.class, () -> useCase.execute(new ImmediateTransferCommand(
                "SOURCE", "DESTINATION", "key-1", reversed)));

        verify(stockWrites, never()).write(any());
    }

    @Test
    void sameSourceAndDestinationIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> useCase.execute(new ImmediateTransferCommand("SOURCE", "SOURCE", null,
                        List.of(line("p-1", "1")))));
        verify(stockWrites, never()).write(any());
    }

    @Test
    void emptyItemsAreRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> useCase.execute(new ImmediateTransferCommand("SOURCE", "DESTINATION", null, List.of())));
        verify(stockWrites, never()).write(any());
    }

    private ImmediateTransferCommand command(String key, ImmediateTransferRequestLine... lines) {
        return new ImmediateTransferCommand("SOURCE", "DESTINATION", key, List.of(lines));
    }

    private ImmediateTransferRequestLine line(String productId, String quantity) {
        return new ImmediateTransferRequestLine(productId, new BigDecimal(quantity));
    }

    private String fingerprint(String source, String destination, ImmediateTransferRequestLine... lines) {
        return new ImmediateTransferIdentityPolicy().fingerprint(source, destination, List.of(lines));
    }
}
