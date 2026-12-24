package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

@Component
@Profile("test")
public class InMemorySalesOrderRepository implements SalesOrderRepository {
    private final ConcurrentHashMap<SalesOrderId, SalesOrder> store = new ConcurrentHashMap<>();

    @Override
    public void save(SalesOrder order) { store.put(order.id(), order); }

    @Override
    public SalesOrder findById(SalesOrderId id) { return store.get(id); }

    @Override
    public List<SalesOrder> findAll() { return new ArrayList<>(store.values()); }
}
