package ch.sghaier.mystocky.inventory.domain.reservation.port;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationFilter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface ReservationRepository {
    void save(Reservation reservation);
    Reservation findById(ReservationId id);
    List<Reservation> findAll();
    Page<Reservation> findAll(Pageable pageable, ReservationFilter filter);
    List<Reservation> findByProductId(String productId);
    List<Reservation> findByStatus(ReservationStatus status);
    List<Reservation> findActiveByProductId(String productId);
    List<Reservation> findExpiredActive();
    double sumActiveReservedQuantity(String productId, String unit);
    double sumActiveReservedQuantity(String productId);
    int countActiveByProductId(String productId);
}
