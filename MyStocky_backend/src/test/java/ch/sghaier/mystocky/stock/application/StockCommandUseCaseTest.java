package ch.sghaier.mystocky.stock.application;

import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.stock.api.StockActorPort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.BalanceState;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.MovementSnapshot;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.MovementWrite;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.ProductRef;
import ch.sghaier.mystocky.stock.api.StockEventPort;
import ch.sghaier.mystocky.stock.api.StockLocationPolicyPort;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort.ResolvedQuantity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockCommandUseCaseTest {
    private static final ProductRef PRODUCT = new ProductRef("P-001", "SKU-001");

    @Mock private StockCommandPersistencePort persistence;
    @Mock private StockLocationPolicyPort locations;
    @Mock private StockUnitResolutionPort units;
    @Mock private StockActorPort actor;
    @Mock private StockEventPort events;

    private StockCommandUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new StockCommandUseCase(persistence, locations, units, actor, events);
    }

    @Test
    void entryWritesMovementBalanceAndEventThroughPorts() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", 10.0)).thenReturn(new ResolvedQuantity("piece", 10.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.of(balance(5.0)));
        when(actor.currentUserId()).thenReturn("agent-1");
        when(persistence.saveMovement(any())).thenReturn("MOV-ENTRY");

        var result = useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "LOC-1", 10.0, "PIECE", "receipt", "PO-1", null, null));

        assertThat(result.movementId()).isEqualTo("MOV-ENTRY");
        assertThat(result.balance()).isEqualTo(new StockCommandUseCase.BalanceChange(5.0, 15.0));
        verify(locations).validateForMovement("LOC-1", MovementContext.ENTRY);
        ArgumentCaptor<MovementWrite> movement = ArgumentCaptor.forClass(MovementWrite.class);
        verify(persistence).saveMovement(movement.capture());
        assertThat(movement.getValue().type()).isEqualTo("ENTRY");
        assertThat(movement.getValue().quantity()).isEqualTo(10.0);
        assertThat(movement.getValue().idempotencyKey()).isEqualTo("SRC:PO-1:P-001:LOC-1:ENTRY");
        verify(persistence).saveBalance(any(BalanceState.class));
        verify(events).stockChanged("P-001", "LOC-1", 10.0, "ENTRY");
        var order = inOrder(persistence);
        order.verify(persistence).lockProductForUpdate("P-001");
        order.verify(persistence).findProduct("P-001");
    }

    @Test
    void entryFailsBeforeLocationOrWritesWhenProductIsMissing() {
        when(persistence.findProduct("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> useCase.entry(new StockCommandUseCase.EntryCommand(
                "missing", "LOC-1", 1.0, "piece", "receipt", null, null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unknown product");

        verify(persistence, never()).locationExists(any());
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(locations, units, actor, events);
    }

    @Test
    void entryDoesNotWriteWhenUnitResolutionRejectsTheRequestedUnit() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "crate", 2.0))
                .thenThrow(new IllegalArgumentException("Unknown stock unit: crate"));

        assertThatThrownBy(() -> useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "LOC-1", 2.0, "crate", "receipt", null, null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Unknown stock unit: crate");

        verify(persistence, never()).findBalance(any(), any());
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(actor, events);
    }

    @Test
    void entryDoesNotReinterpretAnExistingBalanceInAnotherUnit() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", 1.0)).thenReturn(new ResolvedQuantity("piece", 1.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.of(balance("carton", 12.0)));

        assertThatThrownBy(() -> useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "LOC-1", 1.0, "piece", "receipt", null, null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Stock balance unit mismatch");

        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(actor, events);
    }

    @Test
    void entryPersistsCanonicalUnitAndExplicitIdempotencyKey() {
        when(persistence.findMovementByIdempotencyKey("client-entry-key")).thenReturn(Optional.empty());
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", 3.0)).thenReturn(new ResolvedQuantity("piece", 3.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.empty());
        when(actor.currentUserId()).thenReturn("agent-1");
        when(persistence.saveMovement(any())).thenReturn("MOV-ENTRY");

        var result = useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "LOC-1", 3.0, "PIECE", "receipt", null, null, "client-entry-key"));

        assertThat(result.unit()).isEqualTo("piece");
        ArgumentCaptor<MovementWrite> movement = ArgumentCaptor.forClass(MovementWrite.class);
        verify(persistence).saveMovement(movement.capture());
        assertThat(movement.getValue().unit()).isEqualTo("piece");
        assertThat(movement.getValue().idempotencyKey()).isEqualTo("client-entry-key");
    }

    @Test
    void replayedEntryReturnsExistingMovementWithoutAnyMutation() {
        when(persistence.findMovementByIdempotencyKey("client-key"))
                .thenReturn(Optional.of(new MovementSnapshot("MOV-EXISTING", 4.0, "piece", "agent-1")));

        var result = useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "LOC-1", 4.0, "piece", "receipt", null, null, "client-key"));

        assertThat(result.movementId()).isEqualTo("MOV-EXISTING");
        assertThat(result.intentLogId()).isEqualTo("IDEMPOTENT-EXISTING");
        assertThat(result.balance()).isNull();
        verifyNoInteractions(locations, units, actor, events);
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
    }

    @Test
    void exitRejectsInsufficientQuantityBeforeWriting() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", 4.0)).thenReturn(new ResolvedQuantity("piece", 4.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.of(balance(3.0)));

        assertThatThrownBy(() -> useCase.exit(new StockCommandUseCase.ExitCommand(
                "P-001", "LOC-1", 4.0, "piece", "sale", "INV-1", null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Insufficient stock");

        verify(locations).validateForMovement("LOC-1", MovementContext.EXIT);
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(events);
    }

    @Test
    void replayedExitReturnsExistingMovementWithoutMutation() {
        when(persistence.findMovementByIdempotencyKey("client-exit-key"))
                .thenReturn(Optional.of(new MovementSnapshot("MOV-EXIT", -5.0, "piece", "agent-1")));

        var result = useCase.exit(new StockCommandUseCase.ExitCommand(
                "P-001", "LOC-1", 5.0, "piece", "sale", null, null, "client-exit-key"));

        assertThat(result.movementId()).isEqualTo("MOV-EXIT");
        assertThat(result.intentLogId()).isEqualTo("IDEMPOTENT-EXISTING");
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(locations, units, events);
    }

    @Test
    void transferPersistsDistinctSignedMovementsAndBothBalances() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("SRC")).thenReturn(true);
        when(persistence.locationExists("DST")).thenReturn(true);
        when(units.resolve("P-001", "piece", 4.0)).thenReturn(new ResolvedQuantity("piece", 4.0, false));
        when(persistence.findBalance("P-001", "SRC")).thenReturn(Optional.of(balance(10.0)));
        when(persistence.findBalance("P-001", "DST")).thenReturn(Optional.of(balance(2.0)));
        when(actor.currentUserId()).thenReturn("admin-1");
        AtomicInteger saved = new AtomicInteger();
        when(persistence.saveMovement(any())).thenAnswer(ignored -> "MOV-" + saved.incrementAndGet());

        var result = useCase.transfer(new StockCommandUseCase.TransferCommand(
                "P-001", "SRC", "DST", 4.0, "piece", "relocation", null));

        assertThat(result.outgoingMovementId()).isNotEqualTo(result.incomingMovementId());
        assertThat(result.sourceBalanceAfter()).isEqualTo(6.0);
        assertThat(result.destinationBalanceAfter()).isEqualTo(6.0);
        verify(locations).validateForMovement("SRC", MovementContext.TRANSFER_SOURCE);
        verify(locations).validateForMovement("DST", MovementContext.TRANSFER_DESTINATION);
        ArgumentCaptor<MovementWrite> movements = ArgumentCaptor.forClass(MovementWrite.class);
        verify(persistence, org.mockito.Mockito.times(2)).saveMovement(movements.capture());
        assertThat(movements.getAllValues()).extracting(MovementWrite::type)
                .containsExactly("TRANSFER_OUT", "TRANSFER_IN");
        assertThat(movements.getAllValues()).extracting(MovementWrite::quantity)
                .containsExactly(-4.0, 4.0);
        verify(persistence, org.mockito.Mockito.times(2)).saveBalance(any(BalanceState.class));
        verify(events).stockChanged("P-001", "SRC", 4.0, "TRANSFER");
    }

    @Test
    void transferRejectsUnknownSourceBeforeReadingBalances() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("UNKNOWN")).thenReturn(false);

        assertThatThrownBy(() -> useCase.transfer(new StockCommandUseCase.TransferCommand(
                "P-001", "UNKNOWN", "DST", 1.0, "piece", "move", null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unknown source location");

        verify(persistence, never()).findBalance(any(), any());
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(events);
    }

    @Test
    void transferPropagatesSecondMovementFailureBeforeBalanceWrites() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("SRC")).thenReturn(true);
        when(persistence.locationExists("DST")).thenReturn(true);
        when(units.resolve("P-001", "piece", 4.0)).thenReturn(new ResolvedQuantity("piece", 4.0, false));
        when(persistence.findBalance("P-001", "SRC")).thenReturn(Optional.of(balance(10.0)));
        when(persistence.findBalance("P-001", "DST")).thenReturn(Optional.of(balance(5.0)));
        when(actor.currentUserId()).thenReturn("admin-1");
        AtomicInteger saves = new AtomicInteger();
        when(persistence.saveMovement(any())).thenAnswer(ignored -> {
            if (saves.incrementAndGet() == 2) throw new IllegalStateException("persist IN failed");
            return "MOV-OUT";
        });

        assertThatThrownBy(() -> useCase.transfer(new StockCommandUseCase.TransferCommand(
                "P-001", "SRC", "DST", 4.0, "piece", "move", null)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("persist IN failed");

        verify(persistence, org.mockito.Mockito.times(2)).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(events);
    }

    @Test
    void adjustmentPreservesSignedDeltaAndRejectsNegativeFinalBalance() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", -2.0)).thenReturn(new ResolvedQuantity("piece", -2.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.of(balance(5.0)));
        when(actor.currentUserId()).thenReturn("admin-1");
        when(persistence.saveMovement(any())).thenReturn("MOV-ADJ");

        var result = useCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                "P-001", "LOC-1", -2.0, "piece", "loss", "COUNT-1"));
        assertThat(result.balance()).isEqualTo(new StockCommandUseCase.BalanceChange(5.0, 3.0));
        ArgumentCaptor<MovementWrite> movement = ArgumentCaptor.forClass(MovementWrite.class);
        verify(persistence).saveMovement(movement.capture());
        assertThat(movement.getValue().type()).isEqualTo("ADJUSTMENT_OUT");

        when(units.resolve("P-001", "piece", -6.0)).thenReturn(new ResolvedQuantity("piece", -6.0, false));
        assertThatThrownBy(() -> useCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                "P-001", "LOC-1", -6.0, "piece", "loss", "COUNT-2")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid adjustment");
    }

    @Test
    void positiveAdjustmentUsesDirectionSpecificReplayKeyAndPersistsFreshOperation() {
        when(persistence.findMovementByIdempotencyKey("SRC:COUNT-3:P-001:LOC-1:ADJUSTMENT_IN"))
                .thenReturn(Optional.empty());
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("LOC-1")).thenReturn(true);
        when(units.resolve("P-001", "piece", 7.0)).thenReturn(new ResolvedQuantity("piece", 7.0, false));
        when(persistence.findBalance("P-001", "LOC-1")).thenReturn(Optional.of(balance(100.0)));
        when(actor.currentUserId()).thenReturn("admin-1");
        when(persistence.saveMovement(any())).thenReturn("MOV-ADJ-IN");

        var result = useCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                "P-001", "LOC-1", 7.0, "piece", "count", "COUNT-3"));

        assertThat(result.balance()).isEqualTo(new StockCommandUseCase.BalanceChange(100.0, 107.0));
        ArgumentCaptor<MovementWrite> movement = ArgumentCaptor.forClass(MovementWrite.class);
        verify(persistence).saveMovement(movement.capture());
        assertThat(movement.getValue().type()).isEqualTo("ADJUSTMENT_IN");
        assertThat(movement.getValue().idempotencyKey())
                .isEqualTo("SRC:COUNT-3:P-001:LOC-1:ADJUSTMENT_IN");
    }

    @Test
    void positiveAdjustmentReplayDoesNotWriteAgain() {
        when(persistence.findMovementByIdempotencyKey("SRC:COUNT-4:P-001:LOC-1:ADJUSTMENT_IN"))
                .thenReturn(Optional.of(new MovementSnapshot("MOV-ADJ-EXISTING", 5.0, "piece", "admin-1")));

        var result = useCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                "P-001", "LOC-1", 5.0, "piece", "count", "COUNT-4"));

        assertThat(result.movementId()).isEqualTo("MOV-ADJ-EXISTING");
        assertThat(result.intentLogId()).isEqualTo("IDEMPOTENT-EXISTING");
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(events);
    }

    @Test
    void negativeAdjustmentReplayUsesOutKeyAndDoesNotWriteAgain() {
        when(persistence.findMovementByIdempotencyKey("SRC:COUNT-5:P-001:LOC-1:ADJUSTMENT_OUT"))
                .thenReturn(Optional.of(new MovementSnapshot("MOV-ADJ-OUT", -5.0, "piece", "admin-1")));

        var result = useCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                "P-001", "LOC-1", -5.0, "piece", "count", "COUNT-5"));

        assertThat(result.movementId()).isEqualTo("MOV-ADJ-OUT");
        assertThat(result.intentLogId()).isEqualTo("IDEMPOTENT-EXISTING");
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
        verifyNoInteractions(events);
    }

    @Test
    void locationValidationRunsBeforeAnyEntryWrite() {
        when(persistence.findProduct("P-001")).thenReturn(Optional.of(PRODUCT));
        when(persistence.locationExists("ROOT")).thenReturn(true);
        org.mockito.Mockito.doThrow(new IllegalArgumentException("not a storage area"))
                .when(locations).validateForMovement("ROOT", MovementContext.ENTRY);

        assertThatThrownBy(() -> useCase.entry(new StockCommandUseCase.EntryCommand(
                "P-001", "ROOT", 1.0, "piece", "receipt", null, null, null)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("not a storage area");
        verify(persistence, never()).saveMovement(any());
        verify(persistence, never()).saveBalance(any());
    }

    private BalanceState balance(double quantity) {
        return balance("piece", quantity);
    }

    private BalanceState balance(String unit, double quantity) {
        LocalDateTime now = LocalDateTime.now();
        return new BalanceState(1L, "P-001", "LOC-1", unit, quantity, 0.0, null, now, now);
    }
}
