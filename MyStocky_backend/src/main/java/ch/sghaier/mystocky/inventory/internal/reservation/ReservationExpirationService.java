package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.events.ReservationExpiredEvent;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReservationExpirationService {

    private final ReservationRepository reservationRepository;

    @Scheduled(fixedRateString = "${inventory.reservation.expiration-interval-ms:60000}")
    public void expireOverdueReservations() {
        List<Reservation> expired = reservationRepository.findExpiredActive();
        if (expired.isEmpty()) return;

        log.info("[RESERVATION] Expiring {} overdue reservations", expired.size());
        for (Reservation reservation : expired) {
            reservation.expire();
            reservationRepository.save(reservation);
            ReservationExpiredEvent event = new ReservationExpiredEvent(
                reservation.id(), reservation.productId(),
                reservation.unit(), reservation.quantity());
            log.info("[RESERVATION] Expired: id={} product={} unit={} qty={}",
                reservation.id(), reservation.productId(), reservation.unit(), reservation.quantity());
        }
    }
}
