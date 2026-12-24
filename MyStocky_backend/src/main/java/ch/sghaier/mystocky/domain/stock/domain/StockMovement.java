package ch.sghaier.mystocky.domain.stock.domain;

import java.time.Instant;

public record StockMovement(
        String id,
        String productId,
        String locationId,
        double quantity,
        MovementType movementType,
        String referenceType,
        String referenceId,
        Instant createdAt,
        String createdBy
) {

    public enum MovementType {
        ENTRY,
        EXIT,
        TRANSFER,
        ADJUSTMENT
    }

    public static StockMovement ledgerEntry(
            String productId,
            String locationId,
            double quantity,
            String referenceType,
            String referenceId,
            String createdBy
    ) {
        return new StockMovement(
                "TBD",
                productId,
                locationId,
                quantity,
                MovementType.ENTRY,
                referenceType,
                referenceId,
                Instant.now(),
                createdBy
        );
    }
}
