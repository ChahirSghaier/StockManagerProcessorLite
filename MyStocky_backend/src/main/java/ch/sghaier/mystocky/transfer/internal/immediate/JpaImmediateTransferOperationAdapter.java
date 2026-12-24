package ch.sghaier.mystocky.transfer.internal.immediate;

import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.services.stock.persistence.ImmediateStockTransferOperationJpa;
import ch.sghaier.mystocky.services.stock.persistence.JpaImmediateStockTransferOperationRepository;
import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferOperationPort;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferOperation;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferResult;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
@RequiredArgsConstructor
public class JpaImmediateTransferOperationAdapter implements ImmediateTransferOperationPort {
    private final JpaImmediateStockTransferOperationRepository operations;
    private final JpaStockMovementRepository movements;
    private final ObjectMapper objectMapper;

    @Override
    public Optional<ImmediateTransferOperation> findByRequestKey(String requestKey) {
        return operations.findById(requestKey).map(this::toDomain);
    }

    @Override
    public boolean hasLegacyMovementForRequestKey(String requestKey) {
        return movements.findByIdempotencyKey(requestKey + "-OUT").isPresent()
                || movements.findByIdempotencyKey(requestKey + "-IN").isPresent();
    }

    @Override
    public void save(ImmediateTransferOperation operation) {
        ImmediateStockTransferOperationJpa entity = new ImmediateStockTransferOperationJpa();
        entity.setRequestKey(operation.requestKey());
        entity.setTransferId(operation.result().transferId());
        entity.setPayloadFingerprint(operation.payloadFingerprint());
        entity.setResponsePayload(serialize(operation.result()));
        entity.setCreatedAt(LocalDateTime.now().toString());
        operations.saveAndFlush(entity);
    }

    private ImmediateTransferOperation toDomain(ImmediateStockTransferOperationJpa entity) {
        return new ImmediateTransferOperation(entity.getRequestKey(), entity.getPayloadFingerprint(),
                deserialize(entity.getResponsePayload()));
    }

    private String serialize(ImmediateTransferResult result) {
        try {
            return objectMapper.writeValueAsString(result);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not persist the transfer response snapshot", exception);
        }
    }

    private ImmediateTransferResult deserialize(String payload) {
        try {
            return objectMapper.readValue(payload, ImmediateTransferResult.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored transfer response snapshot is unreadable", exception);
        }
    }
}
