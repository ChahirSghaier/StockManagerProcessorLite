package ch.sghaier.mystocky.procurement.application;

import ch.sghaier.mystocky.procurement.domain.SupplierId;

import java.math.BigDecimal;
import java.util.List;

public record CreatePurchaseOrderCommand(
        SupplierId supplierId,
        String locationCode,
        String currency,
        List<Line> lines,
        String createdBy
) {
    public record Line(
            String productId,
            String unit,
            double quantity,
            BigDecimal unitPriceHT,
            String discountType,
            BigDecimal discountValue,
            Boolean vatApplicable,
            BigDecimal vatRate
    ) {}
}
