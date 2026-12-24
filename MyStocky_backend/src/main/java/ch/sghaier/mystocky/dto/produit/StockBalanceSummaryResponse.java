package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;

public record StockBalanceSummaryResponse(
        BigDecimal totalQuantity,
        long totalProducts,
        long locationsCount,
        long totalBalances
) {}
