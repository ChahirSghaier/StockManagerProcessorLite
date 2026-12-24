package ch.sghaier.mystocky.inventory.application.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationPolicy;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.api.ReservationAvailabilityPort;
import ch.sghaier.mystocky.inventory.api.ReservationDefaultsPort;
import ch.sghaier.mystocky.inventory.api.ReservationWriteObserver;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
public class InventoryReservationUseCase {
    private final ReservationRepository reservations;
    private final ReservationAvailabilityPort availability;
    private final ReservationDefaultsPort defaults;
    private final ReservationWriteObserver writeObserver;
    private final ReservationPolicy policy = new ReservationPolicy();

    public InventoryReservationUseCase(
            ReservationRepository reservations,
            ReservationAvailabilityPort availability,
            ReservationDefaultsPort defaults,
            ReservationWriteObserver writeObserver) {
        this.reservations = reservations;
        this.availability = availability;
        this.defaults = defaults;
        this.writeObserver = writeObserver;
    }

    @Transactional
    public Reservation create(CreateReservationCommand command) {
        String locationCode = command.locationCode() != null
                ? command.locationCode()
                : defaults.defaultLocationCode();
        String contextType = command.contextType() != null ? command.contextType() : "SYSTEM";
        Instant expiresAt = command.expiresInSeconds() != null
                ? Instant.now().plusSeconds(command.expiresInSeconds())
                : Instant.now().plusSeconds(3600);
        policy.validateCreate(command.quantity(), availability.availableQuantity(command.productId(), command.unit()));
        Reservation reservation = new Reservation(ReservationId.generate(), command.productId(), command.unit(),
                locationCode, command.quantity(), expiresAt, contextType, command.contextId());
        reservations.save(reservation);
        return reservation;
    }

    @Transactional
    public Reservation cancel(String id) {
        ReservationId reservationId = ReservationId.fromString(id);
        Reservation reservation = requireReservation(reservationId);
        policy.validateCancel(reservation);
        reservation.cancel();
        reservations.save(reservation);
        return reservation;
    }

    @Transactional
    public Reservation consume(String id) {
        ReservationId reservationId = ReservationId.fromString(id);
        Reservation reservation = requireReservation(reservationId);
        policy.validateConsume(reservation);
        reservation.consume();
        reservations.save(reservation);
        writeObserver.reservationConsumed(reservation.productId(), reservation.locationCode());
        return reservation;
    }

    private Reservation requireReservation(ReservationId id) {
        Reservation reservation = reservations.findById(id);
        if (reservation == null) {
            throw new IllegalArgumentException("Reservation not found: " + id);
        }
        return reservation;
    }
}
