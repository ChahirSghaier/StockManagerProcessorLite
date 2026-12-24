package ch.sghaier.mystocky.dto.produit;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;

import java.time.LocalDateTime;

public record StockBalanceEntryResponse(
        Long id,
        String productId,
        String locationCode,
        String baseUnit,
        Double currentQuantity,
        LocalDateTime lastMovementTimestamp
) {
    public static StockBalanceEntryResponse from(StockBalanceJpa balance) {
        return new StockBalanceEntryResponse(
                balance.getId(),
                balance.getProductId(),
                balance.getLocationCode(),
                balance.getBaseUnit(),
                balance.getCurrentQuantity(),
                balance.getLastMovementTimestamp()
        );
    }
}
