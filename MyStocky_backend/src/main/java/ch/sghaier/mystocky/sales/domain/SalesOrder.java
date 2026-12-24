package ch.sghaier.mystocky.sales.domain;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class SalesOrder {
    private final SalesOrderId id;
    private SalesOrderStatus status;
    private final List<SalesOrderLine> lines;
    private final Instant createdAt;
    private Instant fulfilledAt;
    private final String createdBy;

    public SalesOrder(SalesOrderId id, List<SalesOrderLine> lines, String createdBy) {
        this(id, SalesOrderStatus.DRAFT, lines, Instant.now(), null, createdBy);
    }

    private SalesOrder(SalesOrderId id, SalesOrderStatus status, List<SalesOrderLine> lines,
            Instant createdAt, Instant fulfilledAt, String createdBy) {
        this.id = id;
        this.status = status;
        this.lines = new ArrayList<>(lines);
        this.createdAt = createdAt;
        this.fulfilledAt = fulfilledAt;
        this.createdBy = createdBy;
    }

    public static SalesOrder reconstruct(SalesOrderId id, SalesOrderStatus status,
            Instant createdAt, Instant fulfilledAt, String createdBy,
            List<SalesOrderLine> lines) {
        return new SalesOrder(id, status, lines, createdAt, fulfilledAt, createdBy);
    }

    public void confirm() {
        if (status != SalesOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot confirm SO in state: " + status);
        }
        if (lines.isEmpty()) {
            throw new IllegalStateException("Cannot confirm SO with no lines");
        }
        if (lines.stream().anyMatch(l -> l.reservationId() == null)) {
            throw new IllegalStateException("All lines must have a reservation before confirmation");
        }
        status = SalesOrderStatus.CONFIRMED;
    }

    public void fulfill() {
        if (!status.canFulfill()) {
            throw new IllegalStateException("Cannot fulfill SO in state: " + status);
        }
        status = SalesOrderStatus.FULFILLED;
        fulfilledAt = Instant.now();
    }

    public void cancel() {
        if (status.isTerminal()) {
            throw new IllegalStateException("Cannot cancel SO in terminal state: " + status);
        }
        status = SalesOrderStatus.CANCELLED;
    }

    public SalesOrderId id() { return id; }
    public SalesOrderStatus status() { return status; }
    public List<SalesOrderLine> lines() { return Collections.unmodifiableList(lines); }
    public Instant createdAt() { return createdAt; }
    public Instant fulfilledAt() { return fulfilledAt; }
    public String createdBy() { return createdBy; }
}
