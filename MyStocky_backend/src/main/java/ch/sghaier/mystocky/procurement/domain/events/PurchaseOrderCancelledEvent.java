package ch.sghaier.mystocky.procurement.domain.events;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;

public record PurchaseOrderCancelledEvent(PurchaseOrderId orderId) {}
