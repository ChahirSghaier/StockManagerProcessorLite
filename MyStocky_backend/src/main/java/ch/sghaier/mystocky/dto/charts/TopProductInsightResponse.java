package ch.sghaier.mystocky.dto.charts;

import java.math.BigDecimal;

public record TopProductInsightResponse(
        String productId,
        String label,
        BigDecimal estimatedProfit,
        long salesInvoiceCount,
        long purchaseInvoiceCount,
        BigDecimal soldQuantity,
        BigDecimal purchasedQuantity
) {
}
