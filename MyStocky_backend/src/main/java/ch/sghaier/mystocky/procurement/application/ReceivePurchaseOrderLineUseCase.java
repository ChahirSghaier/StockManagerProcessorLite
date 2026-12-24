package ch.sghaier.mystocky.procurement.application;

import ch.sghaier.mystocky.procurement.api.PurchaseOrderRepositoryPort;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderPolicy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class ReceivePurchaseOrderLineUseCase {
    private final PurchaseOrderRepositoryPort purchaseOrders;
    private final ReceivingLocationPort receivingLocations;
    private final StockWritePort stockWrites;
    private final PurchaseOrderPolicy policy = new PurchaseOrderPolicy();

    public ReceivePurchaseOrderLineUseCase(PurchaseOrderRepositoryPort purchaseOrders,
                                           ReceivingLocationPort receivingLocations,
                                           StockWritePort stockWrites) {
        this.purchaseOrders = purchaseOrders;
        this.receivingLocations = receivingLocations;
        this.stockWrites = stockWrites;
    }

    @Transactional
    public ReceivePurchaseOrderLineResult execute(ReceivePurchaseOrderLineCommand command) {
        PurchaseOrder order = purchaseOrders.findById(command.purchaseOrderId());
        if (order == null) {
            throw new IllegalArgumentException("Purchase order not found: " + command.purchaseOrderId());
        }

        policy.validateReceive(order, command.lineIndex());
        policy.validateStockMovementAllowed(order);
        PurchaseOrderLine line = order.lines().get(command.lineIndex());
        policy.validateReceiveQuantity(command.quantity(), line.remainingQuantity());
        receivingLocations.validateForReceiving(order.locationCode());

        StockWritePort.ReceiptResult stockResult = stockWrites.recordReceipt(
                line.productId(), order.locationCode(), line.unit(), command.quantity(),
                "PURCHASE_ORDER", order.id().toString());
        if (!stockResult.success()) {
            log.warn("[PO] Receipt failed: order={} line={} product={} error={}",
                    order.id(), command.lineIndex(), line.productId(), stockResult.errorMessage());
            throw new StockReceiptFailedException(stockResult.errorMessage());
        }

        order.receiveLine(command.lineIndex(), command.quantity());
        purchaseOrders.save(order);

        log.info("[PO] Goods received: order={} line={} product={} qty={} movement={} poStatus={}",
                order.id(), command.lineIndex(), line.productId(), command.quantity(),
                stockResult.movementId(), order.status());
        return new ReceivePurchaseOrderLineResult(stockResult.movementId());
    }
}
