package ch.sghaier.mystocky.stock.internal.jpa;

import ch.sghaier.mystocky.stock.api.StockInitializationOperationPort;
import ch.sghaier.mystocky.stock.domain.StockInitializationOperation;
import ch.sghaier.mystocky.stock.domain.StockInitializationResult;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
@Profile({"jpa", "test"})
public class JpaStockInitializationOperationAdapter implements StockInitializationOperationPort {
    private final JpaStockInitializationOperationRepository operations;
    private final ObjectMapper objectMapper;

    public JpaStockInitializationOperationAdapter(JpaStockInitializationOperationRepository operations,
                                                   ObjectMapper objectMapper) {
        this.operations = operations;
        this.objectMapper = objectMapper;
    }

    @Override
    public Optional<StockInitializationOperation> findByRequestKey(String requestKey) {
        return operations.findById(requestKey).map(this::toDomain);
    }

    @Override
    public void save(StockInitializationOperation operation) {
        StockInitializationOperationJpa entity = new StockInitializationOperationJpa();
        entity.setRequestKey(operation.requestKey());
        entity.setPayloadFingerprint(operation.payloadFingerprint());
        entity.setResponsePayload(serialize(operation.result()));
        entity.setMovementId(operation.result().movementId());
        entity.setCreatedAt(LocalDateTime.now().toString());
        operations.saveAndFlush(entity);
    }

    private StockInitializationOperation toDomain(StockInitializationOperationJpa entity) {
        return new StockInitializationOperation(entity.getRequestKey(), entity.getPayloadFingerprint(),
                deserialize(entity.getResponsePayload()));
    }

    private String serialize(StockInitializationResult result) {
        try {
            return objectMapper.writeValueAsString(result);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not persist the stock initialization response snapshot", exception);
        }
    }

    private StockInitializationResult deserialize(String payload) {
        try {
            return objectMapper.readValue(payload, StockInitializationResult.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored stock initialization response is unreadable", exception);
        }
    }
}
