package ch.sghaier.mystocky.inventory.domain.session;

import ch.sghaier.mystocky.inventory.domain.session.exception.EmptyInventorySessionException;
import ch.sghaier.mystocky.inventory.domain.session.exception.InvalidSessionStateException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

public class InventorySession {
    private final InventorySessionId id;
    private final String sessionNumber;
    private InventorySessionStatus status;
    private final InventoryScope scope;
    private final String scopeLocationCode;
    private final String createdBy;
    private LocalDateTime startedAt;
    private LocalDateTime completedAt;
    private LocalDateTime approvedAt;
    private LocalDateTime cancelledAt;
    private String cancelReason;
    private BigDecimal totalExpected;
    private BigDecimal totalCounted;
    private BigDecimal totalDifference;
    private String notes;
    private final List<InventorySessionLine> lines;
    private final LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public InventorySession(InventorySessionId id, String sessionNumber, InventoryScope scope,
                            String scopeLocationCode, String createdBy, String notes) {
        this.id = Objects.requireNonNull(id);
        this.sessionNumber = Objects.requireNonNull(sessionNumber);
        this.status = InventorySessionStatus.DRAFT;
        this.scope = Objects.requireNonNull(scope);
        this.scopeLocationCode = scopeLocationCode;
        this.createdBy = Objects.requireNonNull(createdBy);
        this.startedAt = null;
        this.completedAt = null;
        this.approvedAt = null;
        this.cancelledAt = null;
        this.cancelReason = null;
        this.totalExpected = BigDecimal.ZERO;
        this.totalCounted = BigDecimal.ZERO;
        this.totalDifference = BigDecimal.ZERO;
        this.notes = notes;
        this.lines = new ArrayList<>();
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    // --- State machine ---

    public void open() {
        assertState(InventorySessionStatus.DRAFT);
        status = InventorySessionStatus.OPEN;
        startedAt = LocalDateTime.now();
        touch();
    }

    public void recordCount(InventorySessionLineId lineId, BigDecimal countedQuantity,
                            String reason, String countedBy) {
        assertStateIn(InventorySessionStatus.OPEN, InventorySessionStatus.COUNTING);
        InventorySessionLine line = findLine(lineId);
        line.recordCount(countedQuantity, reason, countedBy);
        if (status == InventorySessionStatus.OPEN && allLinesCounted()) {
            status = InventorySessionStatus.COUNTING;
        } else if (status == InventorySessionStatus.OPEN) {
            status = InventorySessionStatus.COUNTING;
        }
        recalcTotals();
        touch();
    }

    public void submit() {
        assertState(InventorySessionStatus.COUNTING);
        if (!allLinesCounted()) {
            throw new InvalidSessionStateException("Cannot submit: not all lines have been counted");
        }
        status = InventorySessionStatus.REVIEW;
        touch();
    }

    public void approve() {
        assertState(InventorySessionStatus.REVIEW);
        if (lines.isEmpty()) {
            throw new EmptyInventorySessionException("Cannot approve: session has no lines");
        }
        status = InventorySessionStatus.APPROVED;
        completedAt = LocalDateTime.now();
        approvedAt = LocalDateTime.now();
        touch();
    }

    public void cancel(String reason) {
        if (!status.isCancellable()) {
            throw new InvalidSessionStateException("Cannot cancel session in state: " + status);
        }
        if ((status == InventorySessionStatus.OPEN || status == InventorySessionStatus.COUNTING)
                && (reason == null || reason.isBlank())) {
            throw new IllegalArgumentException("cancelReason is required when cancelling from " + status);
        }
        this.cancelReason = reason;
        this.cancelledAt = LocalDateTime.now();
        this.status = InventorySessionStatus.CANCELLED;
        touch();
    }

    // --- Line management ---

    public void addLine(String productId, String locationCode, String unit, BigDecimal expectedQuantity) {
        if (status.isWriteFrozen()) {
            throw new InvalidSessionStateException("Cannot add line in state: " + status);
        }
        InventorySessionLine line = new InventorySessionLine(id, productId, locationCode, unit, expectedQuantity);
        lines.add(line);
        recalcTotals();
        touch();
    }

    // --- Queries ---

    public boolean allLinesCounted() {
        return lines.stream().allMatch(l -> l.getCountedQuantity() != null);
    }

    public List<InventorySessionLine> getLinesNeedingAdjustment() {
        return lines.stream().filter(InventorySessionLine::needsAdjustment).toList();
    }

    // --- Internal ---

    private void assertState(InventorySessionStatus expected) {
        if (status != expected) {
            throw new InvalidSessionStateException(
                "Expected state " + expected + " but was " + status);
        }
    }

    private void assertStateIn(InventorySessionStatus... allowed) {
        for (InventorySessionStatus s : allowed) {
            if (status == s) return;
        }
        throw new InvalidSessionStateException("Invalid state " + status + " for this operation");
    }

    private InventorySessionLine findLine(InventorySessionLineId lineId) {
        return lines.stream()
            .filter(l -> l.getId().equals(lineId))
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Line not found: " + lineId));
    }

    private void recalcTotals() {
        totalExpected = lines.stream()
            .map(InventorySessionLine::getExpectedQuantity)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalCounted = lines.stream()
            .filter(l -> l.getCountedQuantity() != null)
            .map(InventorySessionLine::getCountedQuantity)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        totalDifference = lines.stream()
            .map(InventorySessionLine::getDifference)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void touch() {
        updatedAt = LocalDateTime.now();
    }

    /**
     * Infrastructure only. Reconstructs an existing aggregate from persistence.
     * Does not validate invariants (assumes they were validated when the aggregate
     * was initially created). Not intended for use by application services.
     */
    public static InventorySession reconstruct(InventorySessionId id, String sessionNumber,
                                                InventorySessionStatus status, InventoryScope scope,
                                                String scopeLocationCode, String createdBy,
                                                LocalDateTime startedAt, LocalDateTime completedAt,
                                                LocalDateTime approvedAt, LocalDateTime cancelledAt,
                                                String cancelReason, BigDecimal totalExpected,
                                                BigDecimal totalCounted, BigDecimal totalDifference,
                                                String notes, List<InventorySessionLine> lines,
                                                LocalDateTime createdAt, LocalDateTime updatedAt) {
        InventorySession session = new InventorySession(id, sessionNumber, scope, scopeLocationCode, createdBy, notes);
        session.status = status;
        session.startedAt = startedAt;
        session.completedAt = completedAt;
        session.approvedAt = approvedAt;
        session.cancelledAt = cancelledAt;
        session.cancelReason = cancelReason;
        session.totalExpected = totalExpected;
        session.totalCounted = totalCounted;
        session.totalDifference = totalDifference;
        session.lines.clear();
        session.lines.addAll(lines);
        return session;
    }

    // --- Getters ---

    public InventorySessionId getId() { return id; }
    public String getSessionNumber() { return sessionNumber; }
    public InventorySessionStatus getStatus() { return status; }
    public InventoryScope getScope() { return scope; }
    public String getScopeLocationCode() { return scopeLocationCode; }
    public String getCreatedBy() { return createdBy; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public LocalDateTime getApprovedAt() { return approvedAt; }
    public LocalDateTime getCancelledAt() { return cancelledAt; }
    public String getCancelReason() { return cancelReason; }
    public BigDecimal getTotalExpected() { return totalExpected; }
    public BigDecimal getTotalCounted() { return totalCounted; }
    public BigDecimal getTotalDifference() { return totalDifference; }
    public String getNotes() { return notes; }
    public List<InventorySessionLine> getLines() { return Collections.unmodifiableList(lines); }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
