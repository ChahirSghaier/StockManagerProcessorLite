package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationPolicy;
import ch.sghaier.mystocky.inventory.domain.reservation.events.ReservationConsumedEvent;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReservationConsumptionService {

    private final ReservationRepository reservationRepository;
    private final ReservationPolicy reservationPolicy = new ReservationPolicy();

    @Autowired(required = false)
    private InventoryWriteGuard writeGuard;

    public void consume(ReservationId id) {
        Reservation reservation = reservationRepository.findById(id);
        if (reservation == null) throw new IllegalArgumentException("Reservation not found: " + id);

        reservationPolicy.validateConsume(reservation);
        reservation.consume();
        reservationRepository.save(reservation);

        if (writeGuard != null) {
            writeGuard.recordWrite(reservation.productId(), reservation.locationCode(),
                "reservationConsumption", "RESERVATION", WriteContext.RESERVATION_CONSUMPTION);
        }

        ReservationConsumedEvent event = new ReservationConsumedEvent(
            id, reservation.productId(), reservation.unit(), reservation.quantity());
        log.info("[RESERVATION] Consumed: id={} product={} unit={} qty={}",
            id, reservation.productId(), reservation.unit(), reservation.quantity());
    }
}
