package ch.sghaier.mystocky.returns.internal;

import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

@Component
@Profile("test")
public class InMemoryReturnOrderRepository implements ReturnRepositoryPort {
    private final ConcurrentHashMap<ReturnOrderId, ReturnOrder> store = new ConcurrentHashMap<>();

    @Override
    public void save(ReturnOrder order) {
        store.put(order.id(), order);
    }

    @Override
    public ReturnOrder findById(ReturnOrderId id) {
        return store.get(id);
    }

    @Override
    public List<ReturnOrder> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public Page<ReturnOrder> findAll(Pageable pageable, ReturnFilter filter) {
        List<ReturnOrder> all = new ArrayList<>(store.values());
        List<ReturnOrder> filtered = all.stream()
            .filter(r -> matchesStatus(r, filter))
            .filter(r -> matchesDirection(r, filter))
            .filter(r -> matchesLocationCode(r, filter))
            .filter(r -> matchesDateRange(r, filter))
            .filter(r -> matchesSearch(r, filter))
            .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());

        if (start >= filtered.size()) {
            return new PageImpl<>(List.of(), pageable, filtered.size());
        }

        List<ReturnOrder> pageContent = filtered.subList(start, end);
        return new PageImpl<>(pageContent, pageable, filtered.size());
    }

    private boolean matchesStatus(ReturnOrder r, ReturnFilter f) {
        if (f.status() == null || f.status().isBlank()) return true;
        try {
            return r.status() == ReturnOrderStatus.valueOf(f.status().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesDirection(ReturnOrder r, ReturnFilter f) {
        if (f.returnDirection() == null || f.returnDirection().isBlank()) return true;
        try {
            return r.direction() == ReturnDirection.valueOf(f.returnDirection().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesLocationCode(ReturnOrder r, ReturnFilter f) {
        if (f.locationCode() == null || f.locationCode().isBlank()) return true;
        return r.locationCode().equalsIgnoreCase(f.locationCode().trim());
    }

    private boolean matchesDateRange(ReturnOrder r, ReturnFilter f) {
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

    private boolean matchesSearch(ReturnOrder r, ReturnFilter f) {
        if (f.search() == null || f.search().isBlank()) return true;
        String q = f.search().trim().toLowerCase();
        return r.id().toString().toLowerCase().contains(q)
            || r.createdBy().toLowerCase().contains(q)
            || r.locationCode().toLowerCase().contains(q)
            || r.status().name().toLowerCase().contains(q)
            || r.direction().name().toLowerCase().contains(q);
    }
}
