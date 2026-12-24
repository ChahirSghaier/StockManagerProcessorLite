package ch.sghaier.mystocky.procurement.api.dto;

import java.math.BigDecimal;
import java.util.List;

public record CreatePurchaseOrderRequest(
    String supplierId,
    String locationCode,
    String currency,
    List<LineRequest> lines
) {
    public record LineRequest(
        String productId,
        String unit,
        double quantity,
        BigDecimal unitPrice,
        String discountType,
        BigDecimal discountValue,
        Boolean vatApplicable,
        BigDecimal vatRate
    ) {}
}
