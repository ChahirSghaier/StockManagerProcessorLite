package ch.sghaier.mystocky.inventory.internal.reservation;

import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Component
@Profile("test")
public class InMemoryReservationRepository implements ReservationRepository {
    private final ConcurrentHashMap<ReservationId, Reservation> store = new ConcurrentHashMap<>();

    @Override
    public void save(Reservation reservation) {
        store.put(reservation.id(), reservation);
    }

    @Override
    public Reservation findById(ReservationId id) {
        return store.get(id);
    }

    @Override
    public List<Reservation> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public Page<Reservation> findAll(Pageable pageable, ReservationFilter filter) {
        List<Reservation> all = new ArrayList<>(store.values());
        List<Reservation> filtered = all.stream()
            .filter(r -> matchesStatus(r, filter))
            .filter(r -> matchesProductId(r, filter))
            .filter(r -> matchesLocationCode(r, filter))
            .filter(r -> matchesDateRange(r, filter))
            .filter(r -> matchesSearch(r, filter))
            .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());

        if (start >= filtered.size()) {
            return new PageImpl<>(List.of(), pageable, filtered.size());
        }

        List<Reservation> pageContent = filtered.subList(start, end);
        return new PageImpl<>(pageContent, pageable, filtered.size());
    }

    @Override
    public List<Reservation> findByProductId(String productId) {
        return store.values().stream()
            .filter(r -> r.productId().equals(productId))
            .collect(Collectors.toList());
    }

    @Override
    public List<Reservation> findByStatus(ReservationStatus status) {
        return store.values().stream()
            .filter(r -> r.status() == status)
            .collect(Collectors.toList());
    }

    @Override
    public List<Reservation> findActiveByProductId(String productId) {
        return store.values().stream()
            .filter(r -> r.productId().equals(productId) && r.status() == ReservationStatus.ACTIVE)
            .collect(Collectors.toList());
    }

    @Override
    public List<Reservation> findExpiredActive() {
        return store.values().stream()
            .filter(r -> r.status() == ReservationStatus.ACTIVE
                      && r.expiresAt() != null
                      && r.expiresAt().isBefore(java.time.Instant.now()))
            .collect(Collectors.toList());
    }

    @Override
    public double sumActiveReservedQuantity(String productId, String unit) {
        return store.values().stream()
            .filter(r -> r.productId().equals(productId)
                      && r.unit().equals(unit)
                      && r.status() == ReservationStatus.ACTIVE)
            .mapToDouble(Reservation::quantity)
            .sum();
    }

    @Override
    public double sumActiveReservedQuantity(String productId) {
        return store.values().stream()
            .filter(r -> r.productId().equals(productId)
                      && r.status() == ReservationStatus.ACTIVE)
            .mapToDouble(Reservation::quantity)
            .sum();
    }

    @Override
    public int countActiveByProductId(String productId) {
        return (int) store.values().stream()
            .filter(r -> r.productId().equals(productId) && r.status() == ReservationStatus.ACTIVE)
            .count();
    }

    private boolean matchesStatus(Reservation r, ReservationFilter f) {
        if (f.status() == null || f.status().isBlank()) return true;
        try {
            return r.status() == ReservationStatus.valueOf(f.status().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesProductId(Reservation r, ReservationFilter f) {
        if (f.productId() == null || f.productId().isBlank()) return true;
        return r.productId().equalsIgnoreCase(f.productId().trim());
    }

    private boolean matchesLocationCode(Reservation r, ReservationFilter f) {
        if (f.locationCode() == null || f.locationCode().isBlank()) return true;
        return r.locationCode().equalsIgnoreCase(f.locationCode().trim());
    }

    private boolean matchesDateRange(Reservation r, ReservationFilter f) {
        if (f.dateFrom() != null && !f.dateFrom().isBlank()) {
            Instant from = Instant.parse(f.dateFrom().trim());
            if (r.createdAt().isBefore(from)) return false;
        }
        if (f.dateTo() != null && !f.dateTo().isBlank()) {
            Instant to = Instant.parse(f.dateTo().trim());
            if (r.createdAt().isAfter(to)) return false;
        }
        return true;
    }

    private boolean matchesSearch(Reservation r, ReservationFilter f) {
        if (f.search() == null || f.search().isBlank()) return true;
        String q = f.search().trim().toLowerCase();
        return r.id().toString().toLowerCase().contains(q)
            || r.productId().toLowerCase().contains(q)
            || r.locationCode().toLowerCase().contains(q)
            || r.status().name().toLowerCase().contains(q)
            || r.contextType().toLowerCase().contains(q);
    }
}
