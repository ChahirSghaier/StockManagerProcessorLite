package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationRepository reservationRepository;
    public Reservation getReservation(ReservationId id) {
        Reservation r = reservationRepository.findById(id);
        if (r == null) throw new IllegalArgumentException("Reservation not found: " + id);
        return r;
    }

    public List<Reservation> getReservationsByProduct(String productId) {
        return reservationRepository.findByProductId(productId);
    }

    public List<Reservation> listAll() {
        return reservationRepository.findAll();
    }

    public Page<Reservation> listAll(Pageable pageable, ReservationFilter filter) {
        return reservationRepository.findAll(pageable, filter);
    }
}
