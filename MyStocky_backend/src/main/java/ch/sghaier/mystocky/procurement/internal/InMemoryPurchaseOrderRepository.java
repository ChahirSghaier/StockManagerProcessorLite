package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Component
@Profile("test")
public class InMemoryPurchaseOrderRepository implements PurchaseOrderRepository {
    private final ConcurrentHashMap<PurchaseOrderId, PurchaseOrder> store = new ConcurrentHashMap<>();

    @Override
    public void save(PurchaseOrder order) {
        store.put(order.id(), order);
    }

    @Override
    public PurchaseOrder findById(PurchaseOrderId id) {
        return store.get(id);
    }

    @Override
    public List<PurchaseOrder> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public List<PurchaseOrder> findByStatus(PurchaseOrderStatus status) {
        return store.values().stream()
            .filter(o -> o.status() == status)
            .collect(Collectors.toList());
    }

    @Override
    public Page<PurchaseOrder> findAll(Pageable pageable, POFilter filter) {
        List<PurchaseOrder> all = new ArrayList<>(store.values());
        List<PurchaseOrder> filtered = all.stream()
            .filter(po -> matchesStatus(po, filter))
            .filter(po -> matchesSearch(po, filter))
            .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());

        if (start >= filtered.size()) {
            return new PageImpl<>(List.of(), pageable, filtered.size());
        }

        List<PurchaseOrder> pageContent = filtered.subList(start, end);
        return new PageImpl<>(pageContent, pageable, filtered.size());
    }

    private boolean matchesStatus(PurchaseOrder po, POFilter f) {
        if (f.status() == null || f.status().isBlank()) return true;
        try {
            return po.status() == PurchaseOrderStatus.valueOf(f.status().toUpperCase());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private boolean matchesSearch(PurchaseOrder po, POFilter f) {
        if (f.search() == null || f.search().isBlank()) return true;
        String q = f.search().trim().toLowerCase();
        return po.id().toString().toLowerCase().contains(q)
            || po.supplierId().toString().toLowerCase().contains(q)
            || po.locationCode().toLowerCase().contains(q)
            || po.createdBy().toLowerCase().contains(q)
            || po.status().name().toLowerCase().contains(q);
    }
}
