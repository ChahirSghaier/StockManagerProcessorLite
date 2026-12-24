package ch.sghaier.mystocky.transfer.internal;

import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface TransferOrderRepository {
    void save(TransferOrder transfer);
    TransferOrder findById(TransferOrderId id);
    List<TransferOrder> findAll();
    Page<TransferOrder> findAll(Pageable pageable, TransferFilter filter);
}
