package ch.sghaier.mystocky.inventory.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ReservationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaReservationRepository;
import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Component
@Profile("jpa")
@RequiredArgsConstructor
public class JpaReservationRepositoryAdapter implements ReservationRepository {

    private final JpaReservationRepository springRepo;

    @Override
    @Transactional
    public void save(Reservation reservation) {
        ReservationJpa entity = springRepo.findById(reservation.id().value().toString())
            .orElseGet(ReservationJpa::new);
        entity.setId(reservation.id().value().toString());
        entity.setProductId(reservation.productId());
        entity.setUnit(reservation.unit());
        entity.setLocationCode(reservation.locationCode());
        entity.setQuantity(reservation.quantity());
        entity.setStatus(reservation.status().name());
        entity.setCreatedAt(reservation.createdAt());
        entity.setExpiresAt(reservation.expiresAt());
        entity.setContextType(reservation.contextType());
        entity.setContextId(reservation.contextId());
        springRepo.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public Reservation findById(ReservationId id) {
        return springRepo.findById(id.value().toString())
            .map(this::toDomain)
            .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Reservation> findAll() {
        return springRepo.findAll().stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<Reservation> findAll(Pageable pageable, ReservationFilter filter) {
        return springRepo.findAll(pageable).map(this::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Reservation> findByProductId(String productId) {
        return springRepo.findByProductId(productId).stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Reservation> findByStatus(ReservationStatus status) {
        return springRepo.findByStatus(status.name()).stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Reservation> findActiveByProductId(String productId) {
        return springRepo.findByProductIdAndStatus(productId, ReservationStatus.ACTIVE.name()).stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Reservation> findExpiredActive() {
        return springRepo.findByStatusAndExpiresAtBefore(ReservationStatus.ACTIVE.name(), Instant.now())
            .stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public double sumActiveReservedQuantity(String productId, String unit) {
        return findActiveByProductId(productId).stream()
            .filter(r -> r.unit().equals(unit))
            .mapToDouble(Reservation::quantity)
            .sum();
    }

    @Override
    @Transactional(readOnly = true)
    public double sumActiveReservedQuantity(String productId) {
        return findActiveByProductId(productId).stream()
            .mapToDouble(Reservation::quantity)
            .sum();
    }

    @Override
    @Transactional(readOnly = true)
    public int countActiveByProductId(String productId) {
        long count = springRepo.findByProductIdAndStatus(productId, ReservationStatus.ACTIVE.name())
            .stream().count();
        return (int) count;
    }

    private Reservation toDomain(ReservationJpa entity) {
        return Reservation.reconstruct(
            new ReservationId(UUID.fromString(entity.getId())),
            entity.getProductId(), entity.getUnit(), entity.getLocationCode(),
            entity.getQuantity(), ReservationStatus.valueOf(entity.getStatus()),
            entity.getCreatedAt(), entity.getExpiresAt(),
            entity.getContextType(), entity.getContextId());
    }
}
