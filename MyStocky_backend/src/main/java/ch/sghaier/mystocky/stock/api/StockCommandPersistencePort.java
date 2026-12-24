package ch.sghaier.mystocky.stock.api;

import java.time.LocalDateTime;
import java.util.Optional;

public interface StockCommandPersistencePort {
    void lockProductForUpdate(String productId);
    Optional<ProductRef> findProduct(String productId);
    boolean locationExists(String locationCode);
    Optional<MovementSnapshot> findMovementByIdempotencyKey(String idempotencyKey);
    Optional<BalanceState> findBalance(String productId, String locationCode);
    BalanceState saveBalance(BalanceState balance);
    String saveMovement(MovementWrite movement);

    record ProductRef(String id, String sku) {}

    record MovementSnapshot(String id, Double quantity, String unit, String userId) {}

    record BalanceState(
            Long id,
            String productId,
            String locationCode,
            String baseUnit,
            Double currentQuantity,
            Double reservedQuantity,
            LocalDateTime lastMovementAt,
            LocalDateTime createdAt,
            LocalDateTime updatedAt) {}

    record MovementWrite(
            String id,
            String productId,
            String sku,
            String type,
            String fromLocationCode,
            String toLocationCode,
            double quantity,
            String unit,
            String enteredUnit,
            Double enteredQuantity,
            Double convertedQuantity,
            String origin,
            String originType,
            String originId,
            String referenceId,
            String referenceNumber,
            String idempotencyKey,
            LocalDateTime timestamp,
            String userId,
            String notes) {}
}
