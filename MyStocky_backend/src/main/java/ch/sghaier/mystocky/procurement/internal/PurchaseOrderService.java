package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderPolicy;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.events.PurchaseOrderApprovedEvent;
import ch.sghaier.mystocky.procurement.domain.events.PurchaseOrderCancelledEvent;
import ch.sghaier.mystocky.procurement.domain.events.PurchaseOrderClosedEvent;
import ch.sghaier.mystocky.procurement.domain.events.PurchaseOrderCreatedEvent;
import ch.sghaier.mystocky.procurement.domain.events.PurchaseOrderSubmittedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class PurchaseOrderService {

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final PurchaseOrderPolicy policy = new PurchaseOrderPolicy();

    public void submit(PurchaseOrderId id) {
        PurchaseOrder po = getOrder(id);
        policy.validateSubmit(po);
        po.submit();
        purchaseOrderRepository.save(po);
        log.info("[PO] Submitted id={}", id);
    }

    public void approve(PurchaseOrderId id) {
        PurchaseOrder po = getOrder(id);
        policy.validateApprove(po);
        po.approve();
        purchaseOrderRepository.save(po);
        log.info("[PO] Approved id={}", id);
    }

    public void cancel(PurchaseOrderId id) {
        PurchaseOrder po = getOrder(id);
        policy.validateCancel(po);
        po.cancel();
        purchaseOrderRepository.save(po);
        log.info("[PO] Cancelled id={}", id);
    }

    public PurchaseOrder getOrder(PurchaseOrderId id) {
        PurchaseOrder po = purchaseOrderRepository.findById(id);
        if (po == null) throw new IllegalArgumentException("Purchase order not found: " + id);
        return po;
    }

    public List<PurchaseOrder> listByStatus(PurchaseOrderStatus status) {
        return purchaseOrderRepository.findByStatus(status);
    }

    public Page<PurchaseOrder> listAll(Pageable pageable, POFilter filter) {
        return purchaseOrderRepository.findAll(pageable, filter != null ? filter : POFilter.empty());
    }
}
