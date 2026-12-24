package ch.sghaier.mystocky.returns.internal;

import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import ch.sghaier.mystocky.returns.api.ReturnStockPort;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReturnService {

    private final ReturnRepositoryPort returnRepository;
    private final ReturnStockPort returnStockPort;
    private final InvoiceReturnStockLinkService invoiceReturnStockLinkService;
    private final ReturnOrderPolicy policy = new ReturnOrderPolicy();

    @Transactional
    public ReturnOrderId create(ReturnDirection direction, String locationCode,
                                 List<ReturnOrderLine> lines, String createdBy) {
        ReturnOrderId id = ReturnOrderId.generate();
        if (direction == ReturnDirection.CUSTOMER_RETURN) {
            invoiceReturnStockLinkService.validateAllocations(lines, null);
        }
        ReturnOrder order = new ReturnOrder(id, direction, locationCode, lines, createdBy);
        returnRepository.save(order);
        log.info("[RETURN] Created id={} direction={} location={} lines={} by={}",
            id, direction, locationCode, lines.size(), createdBy);
        return id;
    }

    @Transactional
    public CompleteResult complete(ReturnOrderId id) {
        ReturnOrder order = returnRepository.findById(id);
        if (order == null) throw new IllegalArgumentException("Return not found: " + id);

        policy.validateComplete(order);
        if (order.direction() == ReturnDirection.CUSTOMER_RETURN) {
            invoiceReturnStockLinkService.validateAllocations(order.lines(), order.id().toString());
        }

        String correlationId = id.toString();
        String movementId = null;

        for (ReturnOrderLine line : order.lines()) {
            ReturnStockPort.MovementResult result;
            if (order.direction() == ReturnDirection.CUSTOMER_RETURN) {
                result = returnStockPort.writeIn(
                    line.productId(), order.locationCode(), line.unit(),
                    line.quantity(), "RETURN", correlationId);
            } else {
                result = returnStockPort.writeOut(
                    line.productId(), order.locationCode(), line.unit(),
                    line.quantity(), "RETURN", correlationId);
            }

            if (!result.success()) {
                log.warn("[RETURN] Movement failed: id={} product={} error={}",
                    id, line.productId(), result.errorMessage());
                rollback(correlationId);
                markRollbackOnlyWhenTransactional();
                return new CompleteResult(false, result.errorMessage(), null);
            }
            movementId = result.movementId();
        }

        order.complete();
        returnRepository.save(order);
        log.info("[RETURN] Completed id={} direction={} location={} movement={}",
            id, order.direction(), order.locationCode(), movementId);

        return new CompleteResult(true, null, movementId);
    }

    public void confirm(ReturnOrderId id) {
        ReturnOrder order = returnRepository.findById(id);
        if (order == null) throw new IllegalArgumentException("Return not found: " + id);
        policy.validateConfirm(order);
        order.confirm();
        returnRepository.save(order);
        log.info("[RETURN] Confirmed id={}", id);
    }

    public void cancel(ReturnOrderId id) {
        ReturnOrder order = returnRepository.findById(id);
        if (order == null) throw new IllegalArgumentException("Return not found: " + id);
        policy.validateCancel(order);
        order.cancel();
        returnRepository.save(order);
        log.info("[RETURN] Cancelled id={}", id);
    }

    public ReturnOrder getReturn(ReturnOrderId id) {
        ReturnOrder r = returnRepository.findById(id);
        if (r == null) throw new IllegalArgumentException("Return not found: " + id);
        return r;
    }

    public Page<ReturnOrder> listAll(Pageable pageable, ReturnFilter filter) {
        return returnRepository.findAll(pageable, filter != null ? filter : ReturnFilter.empty());
    }

    private void rollback(String correlationId) {
        log.warn("[RETURN] Rollback triggered for correlationId={}", correlationId);
    }

    private void markRollbackOnlyWhenTransactional() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        }
    }

    public record CompleteResult(boolean success, String errorMessage, String movementId) {}
}
