package ch.sghaier.mystocky.transfer.internal;

import ch.sghaier.mystocky.transfer.api.MovementWritePort;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.transfer.domain.TransferOrderPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class TransferService {

    private final TransferOrderRepository transferRepository;
    private final MovementWritePort movementWritePort;
    private final TransferOrderPolicy policy = new TransferOrderPolicy();

    public TransferOrderId create(String sourceLocation, String destinationLocation,
                                   List<TransferOrderLine> lines, String createdBy) {
        TransferOrderId id = TransferOrderId.generate();
        TransferOrder transfer = new TransferOrder(id, sourceLocation, destinationLocation, lines, createdBy);
        transferRepository.save(transfer);
        log.info("[TRANSFER] Created id={} source={} dest={} lines={} by={}",
            id, sourceLocation, destinationLocation, lines.size(), createdBy);
        return id;
    }

    @Transactional
    public ExecuteResult execute(TransferOrderId id) {
        TransferOrder transfer = transferRepository.findById(id);
        if (transfer == null) throw new IllegalArgumentException("Transfer not found: " + id);

        policy.validateExecute(transfer);
        policy.validateStockMovementAllowed(transfer);

        String correlationId = id.toString();
        String outMovementId = null;
        String inMovementId = null;

        for (TransferOrderLine line : transfer.lines()) {
            MovementWritePort.MovementResult outResult = movementWritePort.writeOut(
                line.productId(), transfer.sourceLocationCode(), line.unit(),
                line.quantity(), "TRANSFER", correlationId);
            if (!outResult.success()) {
                log.warn("[TRANSFER] OUT movement failed: id={} product={} error={}",
                    id, line.productId(), outResult.errorMessage());
                markRollbackOnlyWhenTransactional();
                return new ExecuteResult(false, "OUT movement failed: " + outResult.errorMessage(), null, null);
            }
            outMovementId = outResult.movementId();

            MovementWritePort.MovementResult inResult = movementWritePort.writeIn(
                line.productId(), transfer.destinationLocationCode(), line.unit(),
                line.quantity(), "TRANSFER", correlationId);
            if (!inResult.success()) {
                log.warn("[TRANSFER] IN movement failed after OUT succeeded: id={} product={} error={}",
                    id, line.productId(), inResult.errorMessage());
                markRollbackOnlyWhenTransactional();
                return new ExecuteResult(false, "IN movement failed: " + inResult.errorMessage(),
                    outMovementId, null);
            }
            inMovementId = inResult.movementId();
        }

        transfer.execute();
        transferRepository.save(transfer);

        log.info("[TRANSFER] Executed id={} source={} dest={} lines={} out={} in={}",
            id, transfer.sourceLocationCode(), transfer.destinationLocationCode(),
            transfer.lines().size(), outMovementId, inMovementId);

        return new ExecuteResult(true, null, outMovementId, inMovementId);
    }

    public void cancel(TransferOrderId id) {
        TransferOrder transfer = transferRepository.findById(id);
        if (transfer == null) throw new IllegalArgumentException("Transfer not found: " + id);
        policy.validateCancel(transfer);
        transfer.cancel();
        transferRepository.save(transfer);
        log.info("[TRANSFER] Cancelled id={}", id);
    }

    public TransferOrder getTransfer(TransferOrderId id) {
        TransferOrder t = transferRepository.findById(id);
        if (t == null) throw new IllegalArgumentException("Transfer not found: " + id);
        return t;
    }

    public Page<TransferOrder> listAll(Pageable pageable, TransferFilter filter) {
        return transferRepository.findAll(pageable, filter != null ? filter : TransferFilter.empty());
    }

    private void markRollbackOnlyWhenTransactional() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        }
    }

    public record ExecuteResult(boolean success, String errorMessage,
                                String outMovementId, String inMovementId) {}
}
