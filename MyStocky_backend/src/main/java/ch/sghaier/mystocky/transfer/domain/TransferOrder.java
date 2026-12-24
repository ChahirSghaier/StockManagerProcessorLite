package ch.sghaier.mystocky.transfer.domain;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class TransferOrder {
    private final TransferOrderId id;
    private final String sourceLocationCode;
    private final String destinationLocationCode;
    private TransferOrderStatus status;
    private final List<TransferOrderLine> lines;
    private final Instant createdAt;
    private Instant executedAt;
    private final String createdBy;

    public TransferOrder(TransferOrderId id, String sourceLocationCode,
                         String destinationLocationCode, List<TransferOrderLine> lines,
                         String createdBy) {
        this(id, sourceLocationCode, destinationLocationCode, TransferOrderStatus.DRAFT,
            lines, Instant.now(), null, createdBy);
    }

    private TransferOrder(TransferOrderId id, String sourceLocationCode,
            String destinationLocationCode, TransferOrderStatus status,
            List<TransferOrderLine> lines, Instant createdAt, Instant executedAt,
            String createdBy) {
        this.id = id;
        this.sourceLocationCode = sourceLocationCode;
        this.destinationLocationCode = destinationLocationCode;
        this.status = status;
        this.lines = new ArrayList<>(lines);
        this.createdAt = createdAt;
        this.executedAt = executedAt;
        this.createdBy = createdBy;
    }

    public static TransferOrder reconstruct(TransferOrderId id, String sourceLocationCode,
            String destinationLocationCode, TransferOrderStatus status,
            Instant createdAt, Instant executedAt, String createdBy,
            List<TransferOrderLine> lines) {
        return new TransferOrder(id, sourceLocationCode, destinationLocationCode, status,
            lines, createdAt, executedAt, createdBy);
    }

    public void execute() {
        if (!status.canExecute()) {
            throw new IllegalStateException("Cannot execute transfer in state: " + status);
        }
        if (sourceLocationCode.equals(destinationLocationCode)) {
            throw new IllegalStateException("Source and destination locations must differ");
        }
        if (lines.isEmpty()) {
            throw new IllegalStateException("Cannot execute transfer with no lines");
        }
        status = TransferOrderStatus.COMPLETED;
        executedAt = Instant.now();
    }

    public void cancel() {
        if (status.isTerminal()) {
            throw new IllegalStateException("Cannot cancel transfer in terminal state: " + status);
        }
        status = TransferOrderStatus.CANCELLED;
    }

    public TransferOrderId id() { return id; }
    public String sourceLocationCode() { return sourceLocationCode; }
    public String destinationLocationCode() { return destinationLocationCode; }
    public TransferOrderStatus status() { return status; }
    public List<TransferOrderLine> lines() { return Collections.unmodifiableList(lines); }
    public Instant createdAt() { return createdAt; }
    public Instant executedAt() { return executedAt; }
    public String createdBy() { return createdBy; }
}
