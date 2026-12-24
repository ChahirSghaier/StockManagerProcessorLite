package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record StockBalancePerLocationResponse(
        String locationCode,
        BigDecimal totalQuantity,
        int productCount,
        LocalDateTime lastMovement
) {}
