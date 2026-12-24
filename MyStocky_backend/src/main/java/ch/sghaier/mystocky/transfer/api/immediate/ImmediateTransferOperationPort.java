package ch.sghaier.mystocky.transfer.api.immediate;

import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferOperation;

import java.util.Optional;

public interface ImmediateTransferOperationPort {
    Optional<ImmediateTransferOperation> findByRequestKey(String requestKey);
    boolean hasLegacyMovementForRequestKey(String requestKey);
    void save(ImmediateTransferOperation operation);
}
