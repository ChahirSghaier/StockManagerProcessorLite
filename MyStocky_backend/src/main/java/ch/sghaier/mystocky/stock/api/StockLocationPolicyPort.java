package ch.sghaier.mystocky.stock.api;

import ch.sghaier.mystocky.domain.location.MovementContext;

public interface StockLocationPolicyPort {
    void validateForMovement(String locationCode, MovementContext context);
}
