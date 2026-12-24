package ch.sghaier.mystocky.procurement.domain.events;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.SupplierId;

public record PurchaseOrderCreatedEvent(
    PurchaseOrderId orderId,
    SupplierId supplierId,
    String locationCode,
    int lineCount,
    String createdBy
) {}
