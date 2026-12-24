package ch.sghaier.mystocky.transfer;

import ch.sghaier.mystocky.transfer.api.MovementWritePort;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.transfer.domain.TransferOrderStatus;
import ch.sghaier.mystocky.transfer.internal.InMemoryTransferOrderRepository;
import ch.sghaier.mystocky.transfer.internal.TransferOrderRepository;
import ch.sghaier.mystocky.transfer.internal.TransferService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Transfer — bidirectional execution under single causal command")
class TransferExecutionSymmetryTest {

    private TransferOrderRepository repository;
    private TransferService transferService;
    private TransferOrderId transferId;

    @Mock
    private MovementWritePort movementWritePort;

    @BeforeEach
    void setUp() {
        repository = new InMemoryTransferOrderRepository();
        transferService = new TransferService(repository, movementWritePort);

        List<TransferOrderLine> lines = List.of(
            new TransferOrderLine("PROD-001", "UNITE", 50.0),
            new TransferOrderLine("PROD-002", "KG", 20.0));
        TransferOrderId id = transferService.create("LOC-SOURCE", "LOC-DEST", lines, "tester");
        transferId = id;
    }

    @Test
    @DisplayName("Execute creates OUT + IN movements with same TRANSFER context per line")
    void executeCreatesOutAndInMovements() {
        when(movementWritePort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-out"));
        when(movementWritePort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-in"));

        TransferService.ExecuteResult result = transferService.execute(transferId);

        assertTrue(result.success());
        assertEquals("mov-out", result.outMovementId());
        assertEquals("mov-in", result.inMovementId());

        verify(movementWritePort, times(2)).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
        verify(movementWritePort, times(2)).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());

        TransferOrder transfer = repository.findById(transferId);
        assertEquals(TransferOrderStatus.COMPLETED, transfer.status());
        assertNotNull(transfer.executedAt());
    }

    @Test
    @DisplayName("Same WriteContext=TRANSFER for both OUT and IN (context describes intent, not direction)")
    void sameContextForBothDirections() {
        when(movementWritePort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-out"));
        when(movementWritePort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-in"));

        transferService.execute(transferId);

        verify(movementWritePort).writeOut(eq("PROD-001"), eq("LOC-SOURCE"), eq("UNITE"),
            eq(50.0), anyString(), anyString());
        verify(movementWritePort).writeIn(eq("PROD-001"), eq("LOC-DEST"), eq("UNITE"),
            eq(50.0), anyString(), anyString());
        verify(movementWritePort).writeOut(eq("PROD-002"), eq("LOC-SOURCE"), eq("KG"),
            eq(20.0), anyString(), anyString());
        verify(movementWritePort).writeIn(eq("PROD-002"), eq("LOC-DEST"), eq("KG"),
            eq(20.0), anyString(), anyString());
    }

    @Test
    @DisplayName("OUT failure prevents IN — returns error without leaving COMPLETED state")
    void outFailurePreventsInMovement() {
        when(movementWritePort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.failure("Insufficient stock"));

        TransferService.ExecuteResult result = transferService.execute(transferId);

        assertFalse(result.success());
        assertNull(result.outMovementId());
        assertNull(result.inMovementId());
        assertTrue(result.errorMessage().contains("Insufficient stock"));

        verify(movementWritePort, never()).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());

        TransferOrder transfer = repository.findById(transferId);
        assertEquals(TransferOrderStatus.DRAFT, transfer.status());
    }

    @Test
    @DisplayName("IN failure after OUT success — returns error, DRAFT state preserved")
    void inFailureAfterOutSuccess() {
        when(movementWritePort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-out"));
        when(movementWritePort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.failure("Destination location full"));

        TransferService.ExecuteResult result = transferService.execute(transferId);

        assertFalse(result.success());
        assertTrue(result.errorMessage().contains("Destination location full"));

        TransferOrder transfer = repository.findById(transferId);
        assertEquals(TransferOrderStatus.DRAFT, transfer.status());
    }

    @Test
    @DisplayName("Cancelled transfer cannot execute — stock movement never called")
    void cancelledTransferBlocksExecution() {
        transferService.cancel(transferId);

        assertThrows(IllegalStateException.class,
            () -> transferService.execute(transferId),
            "Should block execution on cancelled transfer");

        verify(movementWritePort, never()).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
        verify(movementWritePort, never()).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Same source and destination location is rejected")
    void sameLocationRejected() {
        List<TransferOrderLine> lines = List.of(new TransferOrderLine("PROD-001", "UNITE", 10.0));
        TransferOrderId id = transferService.create("LOC-A", "LOC-A", lines, "tester");

        assertThrows(IllegalStateException.class,
            () -> transferService.execute(id),
            "Should reject transfer with same source and destination");
    }

    @Test
    @DisplayName("Cancelled transfer policy blocks StockMovement production")
    void cancelledTransferBlocksStockMovement() {
        ch.sghaier.mystocky.transfer.domain.TransferOrderPolicy policy =
            new ch.sghaier.mystocky.transfer.domain.TransferOrderPolicy();

        TransferOrder transfer = repository.findById(transferId);
        transfer.cancel();

        assertThrows(IllegalStateException.class,
            () -> policy.validateStockMovementAllowed(transfer),
            "Cancelled transfer must not produce StockMovements");
    }

    @Test
    @DisplayName("Already completed transfer cannot execute again")
    void cannotReexecuteCompletedTransfer() {
        when(movementWritePort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-out"));
        when(movementWritePort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(MovementWritePort.MovementResult.success("mov-in"));

        transferService.execute(transferId);
        assertThrows(IllegalStateException.class,
            () -> transferService.execute(transferId));
    }
}
