package ch.sghaier.mystocky.inventory.application.reservation;

import ch.sghaier.mystocky.inventory.api.ReservationAvailabilityPort;
import ch.sghaier.mystocky.inventory.api.ReservationDefaultsPort;
import ch.sghaier.mystocky.inventory.api.ReservationWriteObserver;
import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryReservationUseCaseTest {
    @Mock private ReservationRepository reservations;
    @Mock private ReservationAvailabilityPort availability;
    @Mock private ReservationDefaultsPort defaults;
    @Mock private ReservationWriteObserver writeObserver;

    @Test
    void createUsesValidatedAvailabilityAndExistingDefaults() {
        when(availability.availableQuantity("p1", "piece")).thenReturn(5.0);
        when(defaults.defaultLocationCode()).thenReturn("STORE-A");

        Reservation result = useCase().create(new CreateReservationCommand(
                "p1", "piece", null, 2.0, 300L, null, "order-1"));

        assertEquals("STORE-A", result.locationCode());
        assertEquals("SYSTEM", result.contextType());
        assertEquals("order-1", result.contextId());
        assertEquals(ReservationStatus.ACTIVE, result.status());
        verify(reservations).save(result);
    }

    @Test
    void createRejectsInsufficientAvailabilityWithoutPersistence() {
        when(availability.availableQuantity("p1", "piece")).thenReturn(1.0);

        assertThrows(IllegalArgumentException.class, () -> useCase().create(
                new CreateReservationCommand("p1", "piece", "STORE-A", 2.0, null, "ORDER", "o1")));

        verify(reservations, never()).save(any());
    }

    @Test
    void cancelTransitionsAndPersistsActiveReservation() {
        Reservation reservation = activeReservation();
        when(reservations.findById(reservation.id())).thenReturn(reservation);

        Reservation result = useCase().cancel(reservation.id().value().toString());

        assertEquals(ReservationStatus.CANCELLED, result.status());
        verify(reservations).save(reservation);
    }

    @Test
    void consumeTransitionsPersistsAndRecordsTheExistingWriteObservation() {
        Reservation reservation = activeReservation();
        when(reservations.findById(reservation.id())).thenReturn(reservation);

        Reservation result = useCase().consume(reservation.id().value().toString());

        assertEquals(ReservationStatus.CONSUMED, result.status());
        verify(reservations).save(reservation);
        verify(writeObserver).reservationConsumed("p1", "STORE-A");
    }

    @Test
    void consumeRejectsMissingReservationWithoutRecordingAWrite() {
        ReservationId id = ReservationId.generate();
        when(reservations.findById(id)).thenReturn(null);

        assertThrows(IllegalArgumentException.class,
                () -> useCase().consume(id.value().toString()));

        verify(reservations, never()).save(any());
        verify(writeObserver, never()).reservationConsumed(any(), any());
    }

    private InventoryReservationUseCase useCase() {
        return new InventoryReservationUseCase(reservations, availability, defaults, writeObserver);
    }

    private static Reservation activeReservation() {
        return new Reservation(ReservationId.generate(), "p1", "piece", "STORE-A",
                2.0, Instant.now().plusSeconds(600), "ORDER", "o1");
    }
}
