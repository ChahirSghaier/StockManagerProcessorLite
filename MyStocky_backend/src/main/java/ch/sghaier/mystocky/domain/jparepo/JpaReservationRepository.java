package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ReservationJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface JpaReservationRepository extends JpaRepository<ReservationJpa, String> {
    List<ReservationJpa> findByProductId(String productId);
    List<ReservationJpa> findByStatus(String status);
    List<ReservationJpa> findByProductIdAndStatus(String productId, String status);
    List<ReservationJpa> findByStatusAndExpiresAtBefore(String status, java.time.Instant now);
}
