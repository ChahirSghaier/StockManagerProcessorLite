package ch.sghaier.mystocky.transfer.application.immediate;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferOperationPort;
import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferStockWritePort;
import ch.sghaier.mystocky.transfer.api.immediate.ProductLocationCatalogPort;
import ch.sghaier.mystocky.transfer.api.immediate.StockAvailabilityPort;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferIdentityPolicy;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferLine;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferMovement;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferOperation;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferProduct;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferRequestLine;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferResult;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ImmediateTransferUseCase {
    private final ImmediateTransferOperationPort operations;
    private final ProductLocationCatalogPort catalog;
    private final StockAvailabilityPort stockAvailability;
    private final ImmediateTransferStockWritePort stockWrites;
    private final ImmediateTransferIdentityPolicy identityPolicy = new ImmediateTransferIdentityPolicy();

    public ImmediateTransferUseCase(ImmediateTransferOperationPort operations,
                                    ProductLocationCatalogPort catalog,
                                    StockAvailabilityPort stockAvailability,
                                    ImmediateTransferStockWritePort stockWrites) {
        this.operations = operations;
        this.catalog = catalog;
        this.stockAvailability = stockAvailability;
        this.stockWrites = stockWrites;
    }

    @Transactional
    public ImmediateTransferResult execute(ImmediateTransferCommand command) {
        if (command == null) throw new IllegalArgumentException("Transfer request is required");

        String requestKey = hasRequestKey(command.requestKey()) ? command.requestKey() : null;
        String fingerprint = requestKey == null ? null : identityPolicy.fingerprint(
                command.fromLocationCode(), command.toLocationCode(), command.items());
        if (requestKey != null) {
            var existing = operations.findByRequestKey(requestKey);
            if (existing.isPresent()) {
                ImmediateTransferOperation operation = existing.get();
                if (!operation.payloadFingerprint().equals(fingerprint)) {
                    throw new ConflictException("The idempotency key was already used for a different transfer");
                }
                return operation.result();
            }
            if (operations.hasLegacyMovementForRequestKey(requestKey)) {
                throw new ConflictException(
                        "This request key belongs to a legacy transfer and cannot be replayed; use a new key");
            }
        }

        String source = command.fromLocationCode();
        String destination = command.toLocationCode();
        if (source == null || destination == null) {
            throw new IllegalArgumentException("fromLocationCode and toLocationCode are required");
        }
        if (source.equals(destination)) {
            throw new IllegalArgumentException("Source and destination must be different");
        }
        if (command.items() == null || command.items().isEmpty()) {
            throw new IllegalArgumentException("At least one item is required");
        }

        if (!catalog.locationExists(source)) {
            throw new NotFoundException("Source location not found: " + source);
        }
        if (!catalog.locationExists(destination)) {
            throw new NotFoundException("Destination location not found: " + destination);
        }
        catalog.validateTransferLocations(source, destination);

        List<RequestedItem> requestedItems = new ArrayList<>();
        for (ImmediateTransferRequestLine line : command.items()) {
            if (line == null || line.productId() == null || line.quantity() == null) {
                throw new IllegalArgumentException("productId and quantity are required for each item");
            }
            if (line.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Quantity must be positive");
            }
            ImmediateTransferProduct product = catalog.findProduct(line.productId())
                    .orElseThrow(() -> new NotFoundException("Product not found: " + line.productId()));
            if (product.defaultUnit() == null) {
                throw new IllegalStateException("Product has no stock configuration: " + product.id());
            }
            requestedItems.add(new RequestedItem(product, line.quantity()));
        }

        Map<String, BigDecimal> requiredByProduct = new LinkedHashMap<>();
        for (RequestedItem item : requestedItems) {
            requiredByProduct.merge(item.product().id(), item.quantity(), BigDecimal::add);
        }
        for (Map.Entry<String, BigDecimal> required : requiredByProduct.entrySet()) {
            double available = stockAvailability.currentQuantity(required.getKey(), source);
            if (available < required.getValue().doubleValue()) {
                throw new IllegalStateException("Insufficient stock for product " + required.getKey()
                        + " at location " + source
                        + ": required " + required.getValue() + ", available " + available);
            }
        }

        String transferId = UUID.randomUUID().toString();
        List<ImmediateTransferLine> resultLines = requestedItems.stream()
                .map(item -> new ImmediateTransferLine(item.product().id(), item.product().sku(),
                        item.product().name(), item.quantity(), item.product().defaultUnit()))
                .toList();
        ImmediateTransferResult result = new ImmediateTransferResult(
                transferId, "VALIDATED", source, destination, resultLines);

        if (requestKey != null) {
            operations.save(new ImmediateTransferOperation(requestKey, fingerprint, result));
        }

        for (int lineIndex = 0; lineIndex < requestedItems.size(); lineIndex++) {
            RequestedItem item = requestedItems.get(lineIndex);
            String outKey = movementIdempotencyKey(transferId, lineIndex, "OUT");
            String inKey = movementIdempotencyKey(transferId, lineIndex, "IN");
            if (!stockWrites.write(movement(transferId, item, source, destination, outKey,
                    ImmediateTransferMovement.Direction.OUT))) {
                throw new IllegalStateException("Transfer OUT movement was not written");
            }
            if (!stockWrites.write(movement(transferId, item, source, destination, inKey,
                    ImmediateTransferMovement.Direction.IN))) {
                throw new IllegalStateException("Transfer IN movement was not written");
            }
        }
        return result;
    }

    private ImmediateTransferMovement movement(String transferId, RequestedItem item, String source,
                                               String destination, String key,
                                               ImmediateTransferMovement.Direction direction) {
        return new ImmediateTransferMovement(transferId, item.product().id(), item.product().sku(),
                item.product().defaultUnit(), item.quantity(), source, destination, key, direction);
    }

    private String movementIdempotencyKey(String transferId, int lineIndex, String side) {
        return "IMMEDIATE_TRANSFER:" + transferId + ":LINE:" + lineIndex + ":" + side;
    }

    private boolean hasRequestKey(String requestKey) {
        return requestKey != null && !requestKey.isBlank();
    }

    private record RequestedItem(ImmediateTransferProduct product, BigDecimal quantity) {}
}
