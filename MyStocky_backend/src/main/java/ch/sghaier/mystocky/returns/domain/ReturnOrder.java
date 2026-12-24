package ch.sghaier.mystocky.returns.domain;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class ReturnOrder {
    private final ReturnOrderId id;
    private ReturnOrderStatus status;
    private final ReturnDirection direction;
    private final String locationCode;
    private final List<ReturnOrderLine> lines;
    private final Instant createdAt;
    private Instant completedAt;
    private final String createdBy;

    public ReturnOrder(ReturnOrderId id, ReturnDirection direction, String locationCode,
                       List<ReturnOrderLine> lines, String createdBy) {
        this(id, ReturnOrderStatus.DRAFT, direction, locationCode, lines, Instant.now(), null, createdBy);
    }

    private ReturnOrder(ReturnOrderId id, ReturnOrderStatus status, ReturnDirection direction,
            String locationCode, List<ReturnOrderLine> lines, Instant createdAt,
            Instant completedAt, String createdBy) {
        this.id = id;
        this.status = status;
        this.direction = direction;
        this.locationCode = locationCode;
        this.lines = new ArrayList<>(lines);
        this.createdAt = createdAt;
        this.completedAt = completedAt;
        this.createdBy = createdBy;
    }

    public static ReturnOrder reconstruct(ReturnOrderId id, ReturnOrderStatus status,
            ReturnDirection direction, String locationCode, Instant createdAt,
            Instant completedAt, String createdBy, List<ReturnOrderLine> lines) {
        return new ReturnOrder(id, status, direction, locationCode, lines, createdAt,
            completedAt, createdBy);
    }

    public void confirm() {
        if (status != ReturnOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot confirm return in state: " + status);
        }
        if (lines.isEmpty()) {
            throw new IllegalStateException("Cannot confirm return with no lines");
        }
        status = ReturnOrderStatus.CONFIRMED;
    }

    public void complete() {
        if (!status.canComplete()) {
            throw new IllegalStateException("Cannot complete return in state: " + status);
        }
        status = ReturnOrderStatus.COMPLETED;
        completedAt = Instant.now();
    }

    public void cancel() {
        if (status.isTerminal()) {
            throw new IllegalStateException("Cannot cancel return in terminal state: " + status);
        }
        status = ReturnOrderStatus.CANCELLED;
    }

    public ReturnOrderId id() { return id; }
    public ReturnOrderStatus status() { return status; }
    public ReturnDirection direction() { return direction; }
    public String locationCode() { return locationCode; }
    public List<ReturnOrderLine> lines() { return Collections.unmodifiableList(lines); }
    public Instant createdAt() { return createdAt; }
    public Instant completedAt() { return completedAt; }
    public String createdBy() { return createdBy; }
}
