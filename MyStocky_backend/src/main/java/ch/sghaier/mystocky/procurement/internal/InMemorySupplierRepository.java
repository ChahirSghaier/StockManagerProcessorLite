package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

@Component
@Profile("test")
public class InMemorySupplierRepository implements SupplierRepository {
    private final ConcurrentHashMap<SupplierId, Supplier> store = new ConcurrentHashMap<>();

    @Override
    public void save(Supplier supplier) {
        store.put(supplier.id(), supplier);
    }

    @Override
    public Supplier findById(SupplierId id) {
        return store.get(id);
    }

    @Override
    public List<Supplier> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public Supplier findByCode(String code) {
        return store.values().stream()
            .filter(s -> s.code().equals(code))
            .findFirst().orElse(null);
    }
}
