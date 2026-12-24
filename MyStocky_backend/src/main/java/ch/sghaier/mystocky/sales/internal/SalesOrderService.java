package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.sales.api.ReservationPort;
import ch.sghaier.mystocky.sales.api.SalesStockPort;
import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import ch.sghaier.mystocky.sales.domain.SalesOrderLine;
import ch.sghaier.mystocky.sales.domain.SalesOrderPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class SalesOrderService {

    private final SalesOrderRepository salesOrderRepository;
    private final SalesStockPort salesStockPort;
    private final ReservationPort reservationPort;
    private final SalesOrderPolicy policy = new SalesOrderPolicy();

    public SalesOrderId create(List<LineRequest> lines, String createdBy) {
        List<SalesOrderLine> domainLines = lines.stream()
            .map(l -> new SalesOrderLine(l.productId(), l.unit(), l.quantity(), l.reservationId(), false))
            .toList();
        SalesOrderId id = SalesOrderId.generate();
        SalesOrder so = new SalesOrder(id, domainLines, createdBy);
        salesOrderRepository.save(so);
        log.info("[SALES] Created id={} lines={} by={}", id, domainLines.size(), createdBy);
        return id;
    }

    public void confirm(SalesOrderId id) {
        SalesOrder so = getOrder(id);
        policy.validateConfirm(so);

        for (SalesOrderLine line : so.lines()) {
            String wh = reservationPort.getLocationCode(line.reservationId());
            if (wh == null) {
                throw new IllegalStateException("Reservation not found: " + line.reservationId());
            }
        }
        so.confirm();
        salesOrderRepository.save(so);
        log.info("[SALES] Confirmed id={}", id);
    }

    public FulfillResult fulfill(SalesOrderId id) {
        SalesOrder so = getOrder(id);
        policy.validateFulfill(so);

        String correlationId = id.toString();
        String lastMovementId = null;
        for (SalesOrderLine line : so.lines()) {
            String locationCode = reservationPort.getLocationCode(line.reservationId());

            boolean consumed = reservationPort.consume(line.reservationId(), "SALE", correlationId);
            if (!consumed) {
                log.warn("[SALES] Reservation consumption failed: so={} reservation={}",
                    id, line.reservationId());
                return new FulfillResult(false, "Reservation consumption failed: " + line.reservationId(), null);
            }

            SalesStockPort.MovementResult stockResult = salesStockPort.writeOut(
                line.productId(), locationCode, line.unit(),
                line.quantity(), "SALE", correlationId);
            if (!stockResult.success()) {
                log.warn("[SALES] Stock write failed: so={} product={} error={}",
                    id, line.productId(), stockResult.errorMessage());
                return new FulfillResult(false, "Stock write failed: " + stockResult.errorMessage(), null);
            }
            lastMovementId = stockResult.movementId();

            log.info("[SALES] Fulfilled line: so={} product={} qty={} reservation={} movement={}",
                id, line.productId(), line.quantity(), line.reservationId(), stockResult.movementId());
        }

        so.fulfill();
        salesOrderRepository.save(so);

        log.info("[SALES] Fulfilled id={}", id);
        return new FulfillResult(true, null, lastMovementId);
    }

    public void cancel(SalesOrderId id) {
        SalesOrder so = getOrder(id);
        policy.validateCancel(so);
        so.cancel();
        salesOrderRepository.save(so);
        log.info("[SALES] Cancelled id={}", id);
    }

    public SalesOrder getOrder(SalesOrderId id) {
        SalesOrder so = salesOrderRepository.findById(id);
        if (so == null) throw new IllegalArgumentException("Sales order not found: " + id);
        return so;
    }

    public List<SalesOrder> listAll() { return salesOrderRepository.findAll(); }

    public record LineRequest(String productId, String unit, double quantity, String reservationId) {}
    public record FulfillResult(boolean success, String errorMessage, String movementId) {}
}
