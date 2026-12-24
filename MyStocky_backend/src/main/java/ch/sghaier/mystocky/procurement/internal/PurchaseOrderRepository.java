package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.api.PurchaseOrderRepositoryPort;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface PurchaseOrderRepository extends PurchaseOrderRepositoryPort {
    PurchaseOrder findById(PurchaseOrderId id);
    List<PurchaseOrder> findAll();
    List<PurchaseOrder> findByStatus(PurchaseOrderStatus status);
    Page<PurchaseOrder> findAll(Pageable pageable, POFilter filter);
}
