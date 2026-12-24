package ch.sghaier.mystocky.procurement.application;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;

public record ReceivePurchaseOrderLineCommand(PurchaseOrderId purchaseOrderId, int lineIndex, double quantity) {}
