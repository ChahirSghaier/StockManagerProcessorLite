package ch.sghaier.mystocky.procurement.api;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;

public interface PurchaseOrderRepositoryPort {
    void save(PurchaseOrder order);
    PurchaseOrder findById(PurchaseOrderId id);
}
