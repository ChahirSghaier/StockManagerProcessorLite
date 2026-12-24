package ch.sghaier.mystocky.returns.api;

import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.internal.ReturnFilter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface ReturnRepositoryPort {
    void save(ReturnOrder order);
    ReturnOrder findById(ReturnOrderId id);
    List<ReturnOrder> findAll();
    Page<ReturnOrder> findAll(Pageable pageable, ReturnFilter filter);
}
