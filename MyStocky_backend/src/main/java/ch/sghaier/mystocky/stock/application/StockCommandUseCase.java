package ch.sghaier.mystocky.stock.application;

import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.domain.stock.domain.StockEntryPolicy;
import ch.sghaier.mystocky.domain.stock.domain.StockExitPolicy;
import ch.sghaier.mystocky.domain.stock.domain.policy.StockAdjustmentPolicy;
import ch.sghaier.mystocky.domain.stock.domain.policy.StockTransferPolicy;
import ch.sghaier.mystocky.stock.api.StockActorPort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.BalanceState;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.MovementSnapshot;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.MovementWrite;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.ProductRef;
import ch.sghaier.mystocky.stock.api.StockEventPort;
import ch.sghaier.mystocky.stock.api.StockLocationPolicyPort;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort.ResolvedQuantity;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class StockCommandUseCase {
    private final StockCommandPersistencePort persistence;
    private final StockLocationPolicyPort locations;
    private final StockUnitResolutionPort units;
    private final StockActorPort actor;
    private final StockEventPort events;

    public StockCommandUseCase(StockCommandPersistencePort persistence,
                               StockLocationPolicyPort locations,
                               StockUnitResolutionPort units,
                               StockActorPort actor,
                               StockEventPort events) {
        this.persistence = persistence;
        this.locations = locations;
        this.units = units;
        this.actor = actor;
        this.events = events;
    }

    @Transactional
    public List<EntryResult> entryBatch(List<EntryCommand> commands) {
        if (commands == null || commands.isEmpty()) return List.of();
        return commands.stream().map(this::entryWithinTransaction).toList();
    }

    @Transactional
    public EntryResult entry(EntryCommand command) {
        return entryWithinTransaction(command);
    }

    private EntryResult entryWithinTransaction(EntryCommand command) {
        String idempotencyKey = resolveIdempotencyKey(command.idempotencyKey(), command.sourceReference(),
                command.productId(), command.locationCode(), "ENTRY");
        if (idempotencyKey != null) {
            var existing = persistence.findMovementByIdempotencyKey(idempotencyKey);
            if (existing.isPresent()) return existingEntry(command, existing.get());
        }

        StockEntryPolicy.canAccept(command.productId(), command.locationCode(), command.quantity());
        ProductRef product = requireProduct(command.productId());
        requireLocation(command.locationCode(), "Unknown location: ");
        locations.validateForMovement(command.locationCode(), MovementContext.ENTRY);

        String requestedUnit = UnitNormalizer.normalize(command.unit());
        ResolvedQuantity resolved = units.resolve(product.id(), requestedUnit, command.quantity());
        BalanceState balance = persistence.findBalance(product.id(), command.locationCode())
                .orElseGet(() -> emptyBalance(product, command.locationCode(), resolved.stockUnit()));
        requireBalanceUnit(balance, resolved.stockUnit());
        double previous = quantityOrZero(balance.currentQuantity());
        double next = previous + resolved.stockQuantity();

        String userId = actor.currentUserId();
        MovementWrite movement = movement(product, resolved, "ENTRY", null, command.locationCode(),
                command.reason(), command.sourceReference(), "STOCK_ENTRY", idempotencyKey,
                requestedUnit, command.quantity(), userId);
        String movementId = persistence.saveMovement(movement);
        saveBalance(balance, product.id(), command.locationCode(), resolved.stockUnit(), next);
        events.stockChanged(command.productId(), command.locationCode(), resolved.stockQuantity(), "ENTRY");

        return new EntryResult(true, UUID.randomUUID().toString(), movementId, command.productId(),
                command.locationCode(), resolved.stockQuantity(), resolved.stockUnit(),
                new BalanceChange(previous, next), command.reason(), command.sourceReference(),
                Instant.now().toString(), userId, "INTENT-" + System.currentTimeMillis());
    }

    @Transactional
    public List<ExitResult> exitBatch(List<ExitCommand> commands) {
        if (commands == null || commands.isEmpty()) return List.of();
        return commands.stream().map(this::exitWithinTransaction).toList();
    }

    @Transactional
    public ExitResult exit(ExitCommand command) {
        return exitWithinTransaction(command);
    }

    private ExitResult exitWithinTransaction(ExitCommand command) {
        String idempotencyKey = resolveIdempotencyKey(command.idempotencyKey(), command.destinationReference(),
                command.productId(), command.locationCode(), "EXIT");
        if (idempotencyKey != null) {
            var existing = persistence.findMovementByIdempotencyKey(idempotencyKey);
            if (existing.isPresent()) return existingExit(command, existing.get());
        }

        ProductRef product = requireProduct(command.productId());
        requireLocation(command.locationCode(), "Unknown location: ");
        locations.validateForMovement(command.locationCode(), MovementContext.EXIT);

        String requestedUnit = UnitNormalizer.normalize(command.unit());
        ResolvedQuantity resolved = units.resolve(product.id(), requestedUnit, command.quantity());
        BalanceState balance = persistence.findBalance(product.id(), command.locationCode())
                .orElseThrow(() -> new IllegalArgumentException("Unknown stock balance for product "
                        + command.productId() + " and location " + command.locationCode()));
        requireBalanceUnit(balance, resolved.stockUnit());
        double previous = quantityOrZero(balance.currentQuantity());
        double next = previous - resolved.stockQuantity();
        if (!StockExitPolicy.canRelease(command.productId(), command.locationCode(),
                resolved.stockQuantity(), previous)) {
            throw new IllegalArgumentException("Insufficient stock for product " + command.productId()
                    + " at location " + command.locationCode());
        }

        String userId = actor.currentUserId();
        MovementWrite movement = movement(product, resolved, "EXIT", command.locationCode(), null,
                command.reason(), command.destinationReference(), "STOCK_EXIT", idempotencyKey,
                requestedUnit, command.quantity(), userId);
        String movementId = persistence.saveMovement(movement);
        saveBalance(balance, product.id(), command.locationCode(), resolved.stockUnit(), next);
        events.stockChanged(command.productId(), command.locationCode(), resolved.stockQuantity(), "EXIT");

        return new ExitResult(true, UUID.randomUUID().toString(), movementId, command.productId(),
                command.locationCode(), resolved.stockQuantity(), resolved.stockUnit(),
                new BalanceChange(previous, next), command.reason(), command.destinationReference(),
                Instant.now().toString(), userId, "INTENT-" + System.currentTimeMillis());
    }

    @Transactional
    public TransferResult transfer(TransferCommand command) {
        ProductRef product = requireProduct(command.productId());
        requireLocation(command.sourceLocation(), "Unknown source location: ");
        requireLocation(command.destinationLocation(), "Unknown destination location: ");
        locations.validateForMovement(command.sourceLocation(), MovementContext.TRANSFER_SOURCE);
        locations.validateForMovement(command.destinationLocation(), MovementContext.TRANSFER_DESTINATION);

        String requestedUnit = UnitNormalizer.normalize(command.unit());
        ResolvedQuantity resolved = units.resolve(product.id(), requestedUnit, command.quantity());
        BalanceState source = persistence.findBalance(product.id(), command.sourceLocation())
                .orElseThrow(() -> new IllegalArgumentException("Unknown stock balance for product "
                        + command.productId() + " and source location " + command.sourceLocation()));
        BalanceState destination = persistence.findBalance(product.id(), command.destinationLocation())
                .orElseGet(() -> emptyBalance(product, command.destinationLocation(), resolved.stockUnit()));
        requireBalanceUnit(source, resolved.stockUnit());
        requireBalanceUnit(destination, resolved.stockUnit());
        double sourcePrevious = quantityOrZero(source.currentQuantity());
        double destinationPrevious = quantityOrZero(destination.currentQuantity());
        if (!StockTransferPolicy.canTransfer(command.productId(), command.sourceLocation(),
                command.destinationLocation(), resolved.stockQuantity(), sourcePrevious)) {
            throw new IllegalArgumentException("Insufficient stock available for transfer from " + command.sourceLocation());
        }

        String userId = actor.currentUserId();
        MovementWrite outgoing = movement(product, resolved, "TRANSFER_OUT", command.sourceLocation(), null,
                command.reason(), null, "STOCK_TRANSFER_OUT", null, requestedUnit, command.quantity(), userId);
        MovementWrite incoming = movement(product, resolved, "TRANSFER_IN", null, command.destinationLocation(),
                command.reason(), null, "STOCK_TRANSFER_IN", null, requestedUnit, command.quantity(), userId);
        String outgoingId = persistence.saveMovement(outgoing);
        String incomingId = persistence.saveMovement(incoming);
        saveBalance(source, product.id(), command.sourceLocation(), resolved.stockUnit(),
                sourcePrevious - resolved.stockQuantity());
        saveBalance(destination, product.id(), command.destinationLocation(), resolved.stockUnit(),
                destinationPrevious + resolved.stockQuantity());
        events.stockChanged(command.productId(), command.sourceLocation(), resolved.stockQuantity(), "TRANSFER");

        return new TransferResult(true, UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                outgoingId, incomingId, command.productId(), command.sourceLocation(), command.destinationLocation(),
                resolved.stockQuantity(), resolved.stockUnit(), sourcePrevious,
                sourcePrevious - resolved.stockQuantity(), destinationPrevious,
                destinationPrevious + resolved.stockQuantity(), Instant.now().toString(), userId,
                "INTENT-" + System.currentTimeMillis());
    }

    @Transactional
    public AdjustmentResult adjustment(AdjustmentCommand command) {
        String movementType = command.quantityDelta() > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT";
        String idempotencyKey = command.reference() != null && !command.reference().isBlank()
                ? "SRC:" + command.reference() + ":" + command.productId() + ":" + command.locationCode() + ":" + movementType
                : null;
        if (idempotencyKey != null) {
            var existing = persistence.findMovementByIdempotencyKey(idempotencyKey);
            if (existing.isPresent()) return existingAdjustment(command, existing.get());
        }

        ProductRef product = requireProduct(command.productId());
        requireLocation(command.locationCode(), "Unknown location: ");
        String requestedUnit = UnitNormalizer.normalize(command.unit());
        ResolvedQuantity resolved = units.resolve(product.id(), requestedUnit, command.quantityDelta());
        BalanceState balance = persistence.findBalance(product.id(), command.locationCode())
                .orElseGet(() -> emptyBalance(product, command.locationCode(), resolved.stockUnit()));
        requireBalanceUnit(balance, resolved.stockUnit());
        double previous = quantityOrZero(balance.currentQuantity());
        double next = previous + resolved.stockQuantity();
        if (!StockAdjustmentPolicy.canAdjust(resolved.stockQuantity(), previous)) {
            throw new IllegalArgumentException("Invalid adjustment for product " + command.productId()
                    + " at location " + command.locationCode());
        }

        String actualType = resolved.stockQuantity() > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT";
        String userId = actor.currentUserId();
        MovementWrite movement = movement(product, resolved, actualType, command.locationCode(), null,
                command.reason(), command.reference(), "STOCK_ADJUSTMENT", null,
                requestedUnit, command.quantityDelta(), userId);
        String movementId = persistence.saveMovement(movement);
        saveBalance(balance, product.id(), command.locationCode(), resolved.stockUnit(), next);
        events.stockChanged(command.productId(), command.locationCode(), resolved.stockQuantity(), "ADJUSTMENT");

        return new AdjustmentResult(true, UUID.randomUUID().toString(), movementId, command.productId(),
                command.locationCode(), resolved.stockQuantity(), resolved.stockUnit(), new BalanceChange(previous, next),
                command.reason(), command.reference(), Instant.now().toString(), userId,
                "INTENT-" + System.currentTimeMillis());
    }

    private EntryResult existingEntry(EntryCommand command, MovementSnapshot movement) {
        String userId = movement.userId() != null ? movement.userId() : actor.currentUserId();
        return new EntryResult(true, UUID.randomUUID().toString(), movement.id(), command.productId(),
                command.locationCode(), valueOrZero(movement.quantity()), movement.unit(), null,
                command.reason(), command.sourceReference(), Instant.now().toString(), userId, "IDEMPOTENT-EXISTING");
    }

    private ExitResult existingExit(ExitCommand command, MovementSnapshot movement) {
        String userId = movement.userId() != null ? movement.userId() : actor.currentUserId();
        return new ExitResult(true, UUID.randomUUID().toString(), movement.id(), command.productId(),
                command.locationCode(), valueOrZero(movement.quantity()), movement.unit(), null,
                command.reason(), command.destinationReference(), Instant.now().toString(), userId,
                "IDEMPOTENT-EXISTING");
    }

    private AdjustmentResult existingAdjustment(AdjustmentCommand command, MovementSnapshot movement) {
        String userId = movement.userId() != null ? movement.userId() : actor.currentUserId();
        return new AdjustmentResult(true, UUID.randomUUID().toString(), movement.id(), command.productId(),
                command.locationCode(), valueOrZero(movement.quantity()), movement.unit(), new BalanceChange(0.0, 0.0),
                command.reason(), command.reference(), Instant.now().toString(), userId, "IDEMPOTENT-EXISTING");
    }

    private ProductRef requireProduct(String productId) {
        persistence.lockProductForUpdate(productId);
        return persistence.findProduct(productId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown product: " + productId));
    }

    private void requireLocation(String locationCode, String messagePrefix) {
        if (!persistence.locationExists(locationCode)) {
            throw new IllegalArgumentException(messagePrefix + locationCode);
        }
    }

    private BalanceState emptyBalance(ProductRef product, String locationCode, String unit) {
        LocalDateTime now = LocalDateTime.now();
        return new BalanceState(null, product.id(), locationCode, unit, 0.0, 0.0, null, now, now);
    }

    private void requireBalanceUnit(BalanceState balance, String resolvedUnit) {
        if (balance.baseUnit() == null || balance.baseUnit().isBlank()
                || resolvedUnit == null || resolvedUnit.isBlank()) {
            throw new IllegalArgumentException("Stock balance and resolved units must be explicitly identified");
        }
        String balanceUnit = UnitNormalizer.normalize(balance.baseUnit());
        String canonicalUnit = UnitNormalizer.normalize(resolvedUnit);
        if (!balanceUnit.equals(canonicalUnit)) {
            throw new IllegalArgumentException("Stock balance unit mismatch: existing balance uses "
                    + balance.baseUnit() + " but operation resolves to " + resolvedUnit);
        }
    }

    private void saveBalance(BalanceState original, String productId, String locationCode,
                             String unit, double newQuantity) {
        LocalDateTime now = LocalDateTime.now();
        persistence.saveBalance(new BalanceState(original.id(), productId, locationCode, unit,
                newQuantity, original.reservedQuantity(), now,
                original.createdAt() != null ? original.createdAt() : now, now));
    }

    private MovementWrite movement(ProductRef product, ResolvedQuantity resolved, String type,
                                   String fromLocation, String toLocation, String reason,
                                   String reference, String originType, String explicitIdempotencyKey,
                                   String enteredUnit, Double enteredQuantity, String userId) {
        String locationCode = fromLocation != null ? fromLocation : (toLocation != null ? toLocation : "DEFAULT");
        String idempotencyKey;
        if (explicitIdempotencyKey != null && !explicitIdempotencyKey.isBlank()) {
            idempotencyKey = explicitIdempotencyKey;
        } else if (reference != null && !reference.isBlank()) {
            idempotencyKey = "SRC:" + reference + ":" + product.id() + ":" + locationCode + ":" + type;
        } else {
            idempotencyKey = UUID.randomUUID().toString();
        }
        double movementQuantity = "TRANSFER_OUT".equals(type)
                ? -resolved.stockQuantity()
                : resolved.stockQuantity();
        return new MovementWrite(UUID.randomUUID().toString(), product.id(), product.sku(), type,
                fromLocation, toLocation, movementQuantity, resolved.stockUnit(), enteredUnit,
                enteredQuantity, resolved.converted() ? resolved.stockQuantity() : null,
                "RC2", originType, UUID.randomUUID().toString(), reference, reason,
                idempotencyKey, LocalDateTime.now(), userId, null);
    }

    private String resolveIdempotencyKey(String explicitKey, String reference, String productId,
                                         String locationCode, String movementType) {
        if (explicitKey != null && !explicitKey.isBlank()) return explicitKey;
        if (reference != null && !reference.isBlank()) {
            return "SRC:" + reference + ":" + productId + ":" + locationCode + ":" + movementType;
        }
        return null;
    }

    private double quantityOrZero(Double quantity) {
        return quantity == null ? 0.0d : quantity;
    }

    private double valueOrZero(Double value) {
        return value == null ? 0.0d : value;
    }

    public record EntryCommand(String productId, String locationCode, Double quantity, String unit,
                               String reason, String sourceReference, String notes, String idempotencyKey) {}
    public record ExitCommand(String productId, String locationCode, Double quantity, String unit,
                              String reason, String destinationReference, String notes, String idempotencyKey) {}
    public record TransferCommand(String productId, String sourceLocation, String destinationLocation,
                                  Double quantity, String unit, String reason, String notes) {}
    public record AdjustmentCommand(String productId, String locationCode, Double quantityDelta,
                                    String unit, String reason, String reference) {}
    public record BalanceChange(double previousQuantity, double newQuantity) {}
    public record EntryResult(boolean success, String requestId, String movementId, String productId,
                              String locationCode, double quantity, String unit, BalanceChange balance,
                              String reason, String sourceReference, String timestamp, String executedBy,
                              String intentLogId) {}
    public record ExitResult(boolean success, String requestId, String movementId, String productId,
                             String locationCode, double quantity, String unit, BalanceChange balance,
                             String reason, String destinationReference, String timestamp, String executedBy,
                             String intentLogId) {}
    public record TransferResult(boolean success, String requestId, String correlationId,
                                 String outgoingMovementId, String incomingMovementId, String productId,
                                 String sourceLocation, String destinationLocation, double quantity, String unit,
                                 double sourceBalanceBefore, double sourceBalanceAfter,
                                 double destinationBalanceBefore, double destinationBalanceAfter,
                                 String timestamp, String executedBy, String intentLogId) {}
    public record AdjustmentResult(boolean success, String requestId, String movementId, String productId,
                                   String locationCode, double quantityDelta, String unit, BalanceChange balance,
                                   String reason, String reference, String timestamp, String executedBy,
                                   String intentLogId) {}
}
