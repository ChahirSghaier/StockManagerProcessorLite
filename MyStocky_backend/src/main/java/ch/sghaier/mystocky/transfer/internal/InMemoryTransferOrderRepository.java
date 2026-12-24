package ch.sghaier.mystocky.transfer.internal;

import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderStatus;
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
public class InMemoryTransferOrderRepository implements TransferOrderRepository {
    private final ConcurrentHashMap<TransferOrderId, TransferOrder> store = new ConcurrentHashMap<>();

    @Override
    public void save(TransferOrder transfer) {
        store.put(transfer.id(), transfer);
    }

    @Override
    public TransferOrder findById(TransferOrderId id) {
        return store.get(id);
    }

    @Override
    public List<TransferOrder> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public Page<TransferOrder> findAll(Pageable pageable, TransferFilter filter) {
        List<TransferOrder> all = new ArrayList<>(store.values());
        List<TransferOrder> filtered = all.stream()
            .filter(t -> matchesStatus(t, filter))
            .filter(t -> matchesSourceLocation(t, filter))
            .filter(t -> matchesDestinationLocation(t, filter))
            .filter(t -> matchesDateRange(t, filter))
            .filter(t -> matchesSearch(t, filter))
            .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());

        if (start >= filtered.size()) {
            return new PageImpl<>(List.of(), pageable, filtered.size());
        }

        List<TransferOrder> pageContent = filtered.subList(start, end);
        return new PageImpl<>(pageContent, pageable, filtered.size());
    }

    private boolean matchesStatus(TransferOrder t, TransferFilter f) {
        if (f.status() == null || f.status().isBlank()) return true;
        try {
            return t.status() == TransferOrderStatus.valueOf(f.status().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesSourceLocation(TransferOrder t, TransferFilter f) {
        if (f.sourceLocation() == null || f.sourceLocation().isBlank()) return true;
        return t.sourceLocationCode().equalsIgnoreCase(f.sourceLocation().trim());
    }

    private boolean matchesDestinationLocation(TransferOrder t, TransferFilter f) {
        if (f.destinationLocation() == null || f.destinationLocation().isBlank()) return true;
        return t.destinationLocationCode().equalsIgnoreCase(f.destinationLocation().trim());
    }

    private boolean matchesDateRange(TransferOrder t, TransferFilter f) {
        if (f.dateFrom() != null && !f.dateFrom().isBlank()) {
            Instant from = Instant.parse(f.dateFrom().trim());
            if (t.createdAt().isBefore(from)) return false;
        }
        if (f.dateTo() != null && !f.dateTo().isBlank()) {
            Instant to = Instant.parse(f.dateTo().trim());
            if (t.createdAt().isAfter(to)) return false;
        }
        return true;
    }

    private boolean matchesSearch(TransferOrder t, TransferFilter f) {
        if (f.search() == null || f.search().isBlank()) return true;
        String q = f.search().trim().toLowerCase();
        return t.id().toString().toLowerCase().contains(q)
            || t.sourceLocationCode().toLowerCase().contains(q)
            || t.destinationLocationCode().toLowerCase().contains(q)
            || t.createdBy().toLowerCase().contains(q)
            || t.status().name().toLowerCase().contains(q);
    }
}
