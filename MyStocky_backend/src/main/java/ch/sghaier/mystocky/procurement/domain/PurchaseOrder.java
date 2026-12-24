package ch.sghaier.mystocky.procurement.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class PurchaseOrder {
    private final PurchaseOrderId id;
    private final SupplierId supplierId;
    private final String locationCode;
    private final String currency;
    private PurchaseOrderStatus status;
    private final List<PurchaseOrderLine> lines;
    private final Instant createdAt;
    private Instant approvedAt;
    private Instant closedAt;
    private final String createdBy;

    public PurchaseOrder(PurchaseOrderId id, SupplierId supplierId, String locationCode, String currency,
                         List<PurchaseOrderLine> lines, String createdBy) {
        this.id = id;
        this.supplierId = supplierId;
        this.locationCode = locationCode;
        this.currency = currency;
        this.status = PurchaseOrderStatus.DRAFT;
        this.lines = new ArrayList<>(lines);
        this.createdAt = Instant.now();
        this.createdBy = createdBy;
    }

    // for JPA reconstruction
    public static PurchaseOrder reconstruct(PurchaseOrderId id, SupplierId supplierId,
            String locationCode, String currency, PurchaseOrderStatus status, Instant createdAt,
            Instant approvedAt, Instant closedAt, String createdBy,
            List<PurchaseOrderLine> lines) {
        PurchaseOrder po = new PurchaseOrder(id, supplierId, locationCode, currency, lines, createdBy);
        po.status = status;
        po.approvedAt = approvedAt;
        po.closedAt = closedAt;
        return po;
    }

    public void submit() {
        if (status != PurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot submit PO in state: " + status);
        }
        if (lines.isEmpty()) {
            throw new IllegalStateException("Cannot submit PO with no lines");
        }
        status = PurchaseOrderStatus.PENDING;
    }

    public void approve() {
        if (status != PurchaseOrderStatus.PENDING) {
            throw new IllegalStateException("Cannot approve PO in state: " + status);
        }
        status = PurchaseOrderStatus.APPROVED;
        approvedAt = Instant.now();
    }

    public void cancel() {
        if (status.isTerminal()) {
            throw new IllegalStateException("Cannot cancel PO in terminal state: " + status);
        }
        status = PurchaseOrderStatus.CANCELLED;
        closedAt = Instant.now();
    }

    public PurchaseOrderLine receiveLine(int lineIndex, double quantity) {
        if (!status.canReceive()) {
            throw new IllegalStateException("Cannot receive goods in state: " + status);
        }
        if (lineIndex < 0 || lineIndex >= lines.size()) {
            throw new IllegalArgumentException("Invalid line index: " + lineIndex);
        }
        PurchaseOrderLine line = lines.get(lineIndex);
        if (!line.isReceivable()) {
            throw new IllegalStateException("Line " + lineIndex + " is already complete");
        }
        PurchaseOrderLine updatedLine = line.withReceived(quantity);
        lines.set(lineIndex, updatedLine);

        if (status == PurchaseOrderStatus.APPROVED) {
            status = PurchaseOrderStatus.RECEIVING;
        }
        if (allLinesComplete()) {
            status = PurchaseOrderStatus.CLOSED;
            closedAt = Instant.now();
        }
        return updatedLine;
    }

    public void close() {
        if (status.isTerminal()) {
            throw new IllegalStateException("Cannot close PO in terminal state: " + status);
        }
        if (!allLinesComplete()) {
            throw new IllegalStateException("Cannot close PO with incomplete lines");
        }
        status = PurchaseOrderStatus.CLOSED;
        closedAt = Instant.now();
    }

    private boolean allLinesComplete() {
        return lines.stream().allMatch(l -> l.status() == PurchaseOrderLineStatus.COMPLETE);
    }

    public PurchaseOrderId id() { return id; }
    public SupplierId supplierId() { return supplierId; }
    public String locationCode() { return locationCode; }
    public String currency() { return currency; }
    public PurchaseOrderStatus status() { return status; }
    public List<PurchaseOrderLine> lines() { return Collections.unmodifiableList(lines); }
    public Instant createdAt() { return createdAt; }
    public Instant approvedAt() { return approvedAt; }
    public Instant closedAt() { return closedAt; }
    public String createdBy() { return createdBy; }
}
