package ch.sghaier.mystocky.stock.application;

import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.stock.api.StockActorPort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.BalanceState;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.MovementWrite;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort.ProductRef;
import ch.sghaier.mystocky.stock.api.StockEventPort;
import ch.sghaier.mystocky.stock.api.StockInitializationOperationPort;
import ch.sghaier.mystocky.stock.api.StockLocationPolicyPort;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort;
import ch.sghaier.mystocky.stock.domain.StockInitializationOperation;
import ch.sghaier.mystocky.stock.domain.StockInitializationResult;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class StockInitializeUseCase {
    private final StockCommandPersistencePort persistence;
    private final StockInitializationOperationPort operations;
    private final StockLocationPolicyPort locations;
    private final StockUnitResolutionPort units;
    private final StockActorPort actor;
    private final StockEventPort events;

    public StockInitializeUseCase(StockCommandPersistencePort persistence,
                                  StockInitializationOperationPort operations,
                                  StockLocationPolicyPort locations,
                                  StockUnitResolutionPort units,
                                  StockActorPort actor,
                                  StockEventPort events) {
        this.persistence = persistence;
        this.operations = operations;
        this.locations = locations;
        this.units = units;
        this.actor = actor;
        this.events = events;
    }

    @Transactional
    public StockInitializationResult execute(Command command) {
        validate(command);
        String key = normalizeKey(command.idempotencyKey());
        String normalizedUnit = UnitNormalizer.normalize(command.unit());
        String fingerprint = fingerprint(command, normalizedUnit);

        if (key != null) {
            var existing = operations.findByRequestKey(key);
            if (existing.isPresent()) {
                if (!existing.get().payloadFingerprint().equals(fingerprint)) {
                    throw new ConflictException("Idempotency-Key was already used with different content",
                            "IDEMPOTENCY_KEY_REUSED", "Idempotency-Key");
                }
                return existing.get().result();
            }
        }

        persistence.lockProductForUpdate(command.productId());
        ProductRef product = persistence.findProduct(command.productId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown product: " + command.productId()));
        if (!persistence.locationExists(command.locationCode())) {
            throw new IllegalArgumentException("Unknown location: " + command.locationCode());
        }
        locations.validateForMovement(command.locationCode(), MovementContext.ENTRY);

        StockUnitResolutionPort.ResolvedQuantity resolved = units.resolve(
                product.id(), normalizedUnit, command.quantity());
        if (!Double.isFinite(resolved.stockQuantity()) || resolved.stockQuantity() <= 0) {
            throw new IllegalArgumentException("Resolved initialization quantity must be finite and positive");
        }
        if (persistence.findBalance(product.id(), command.locationCode()).isPresent()) {
            throw new ConflictException("Stock is already initialized for this product and location",
                    "STOCK_ALREADY_INITIALIZED", "locationCode");
        }

        String requestId = UUID.randomUUID().toString();
        String movementId = UUID.randomUUID().toString();
        String userId = actor.currentUserId();
        LocalDateTime now = LocalDateTime.now();
        String movementKey = key == null ? UUID.randomUUID().toString() : "STOCK_INITIALIZATION:" + key;
        MovementWrite movement = new MovementWrite(
                movementId,
                product.id(),
                product.sku(),
                "INITIALIZATION",
                null,
                command.locationCode(),
                resolved.stockQuantity(),
                resolved.stockUnit(),
                normalizedUnit,
                command.quantity(),
                resolved.converted() ? resolved.stockQuantity() : null,
                "RC2",
                "STOCK_INITIALIZATION",
                requestId,
                null,
                command.reason(),
                movementKey,
                now,
                userId,
                command.notes());
        String persistedMovementId = persistence.saveMovement(movement);
        persistence.saveBalance(new BalanceState(null, product.id(), command.locationCode(),
                resolved.stockUnit(), resolved.stockQuantity(), 0.0, now, now, now));

        StockInitializationResult result = new StockInitializationResult(
                requestId,
                persistedMovementId,
                product.id(),
                command.locationCode(),
                command.quantity(),
                normalizedUnit,
                0.0,
                resolved.stockQuantity(),
                now.toString(),
                userId);

        events.stockChanged(product.id(), command.locationCode(), resolved.stockQuantity(), "INITIALIZATION");
        if (key != null) {
            operations.save(new StockInitializationOperation(key, fingerprint, result));
        }
        return result;
    }

    private void validate(Command command) {
        if (command == null
                || command.productId() == null || command.productId().isBlank()
                || command.locationCode() == null || command.locationCode().isBlank()
                || command.unit() == null || command.unit().isBlank()
                || command.quantity() == null
                || !Double.isFinite(command.quantity()) || command.quantity() <= 0) {
            throw new IllegalArgumentException("Product, location, unit and a finite positive quantity are required");
        }
    }

    private String normalizeKey(String key) {
        return key == null || key.isBlank() ? null : key.trim();
    }

    private String fingerprint(Command command, String normalizedUnit) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            update(digest, command.productId());
            update(digest, command.locationCode());
            update(digest, normalizedUnit);
            update(digest, java.math.BigDecimal.valueOf(command.quantity()).stripTrailingZeros().toPlainString());
            update(digest, command.reason());
            update(digest, command.notes());
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private void update(MessageDigest digest, String value) {
        if (value == null) {
            digest.update(ByteBuffer.allocate(Integer.BYTES).putInt(-1).array());
            return;
        }
        byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
        digest.update(ByteBuffer.allocate(Integer.BYTES).putInt(bytes.length).array());
        digest.update(bytes);
    }

    public record Command(String productId, String locationCode, Double quantity, String unit,
                         String reason, String notes, String idempotencyKey) {}
}
