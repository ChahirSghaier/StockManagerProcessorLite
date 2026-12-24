package ch.sghaier.mystocky.procurement.api.dto;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import java.math.BigDecimal;

public record PurchaseOrderLineResponse(
    String productId,
    String unit,
    double orderedQuantity,
    double receivedQuantity,
    BigDecimal unitPriceHT,
    BigDecimal grossHT,
    String discountType,
    BigDecimal discountValue,
    BigDecimal discountAmount,
    BigDecimal netHT,
    boolean vatApplicable,
    BigDecimal vatRate,
    BigDecimal vatAmount,
    BigDecimal totalTTC,
    String status,
    double remainingQuantity,
    boolean receivable
) {
    public static PurchaseOrderLineResponse from(PurchaseOrderLine line) {
        return new PurchaseOrderLineResponse(
            line.productId(),
            line.unit(),
            line.orderedQuantity(),
            line.receivedQuantity(),
            line.unitPriceHT(),
            line.grossHT(),
            line.discountType(),
            line.discountValue(),
            line.discountAmount(),
            line.netHT(),
            line.vatApplicable(),
            line.vatRate(),
            line.vatAmount(),
            line.totalTTC(),
            line.status().name(),
            line.remainingQuantity(),
            line.isReceivable()
        );
    }
}
