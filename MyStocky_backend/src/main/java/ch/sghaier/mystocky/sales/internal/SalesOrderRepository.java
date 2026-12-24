package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import java.util.List;

public interface SalesOrderRepository {
    void save(SalesOrder order);
    SalesOrder findById(SalesOrderId id);
    List<SalesOrder> findAll();
}
