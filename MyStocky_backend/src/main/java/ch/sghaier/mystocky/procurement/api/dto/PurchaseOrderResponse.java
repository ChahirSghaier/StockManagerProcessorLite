package ch.sghaier.mystocky.procurement.api.dto;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import java.time.Instant;
import java.util.List;

public record PurchaseOrderResponse(
    String id,
    String supplierId,
    String locationCode,
    String currency,
    String status,
    List<PurchaseOrderLineResponse> lines,
    Instant createdAt,
    Instant approvedAt,
    Instant closedAt,
    String createdBy
) {
    public static PurchaseOrderResponse from(PurchaseOrder po) {
        return new PurchaseOrderResponse(
            po.id().toString(),
            po.supplierId().toString(),
            po.locationCode(),
            po.currency(),
            po.status().name(),
            po.lines().stream().map(PurchaseOrderLineResponse::from).toList(),
            po.createdAt(),
            po.approvedAt(),
            po.closedAt(),
            po.createdBy()
        );
    }
}
