package ch.sghaier.mystocky.inventory.domain.reservation;

import java.time.Instant;

public class Reservation {
    private final ReservationId id;
    private final String productId;
    private final String unit;
    private final String locationCode;
    private final double quantity;
    private ReservationStatus status;
    private final Instant createdAt;
    private final Instant expiresAt;
    private final String contextType;
    private final String contextId;

    public static Reservation reconstruct(ReservationId id, String productId, String unit,
                                           String locationCode, double quantity,
                                           ReservationStatus status, Instant createdAt,
                                           Instant expiresAt, String contextType, String contextId) {
        return new Reservation(id, productId, unit, locationCode,
            quantity, status, createdAt, expiresAt, contextType, contextId);
    }

    public Reservation(ReservationId id, String productId, String unit, String locationCode,
                        double quantity, Instant expiresAt, String contextType, String contextId) {
        this(id, productId, unit, locationCode, quantity,
            ReservationStatus.ACTIVE, Instant.now(), expiresAt, contextType, contextId);
    }

    private Reservation(ReservationId id, String productId, String unit, String locationCode,
                        double quantity, ReservationStatus status, Instant createdAt,
                        Instant expiresAt, String contextType, String contextId) {
        this.id = id;
        this.productId = productId;
        this.unit = unit;
        this.locationCode = locationCode;
        this.quantity = quantity;
        this.status = status;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
        this.contextType = contextType;
        this.contextId = contextId;
    }

    public void consume() {
        if (status != ReservationStatus.ACTIVE) {
            throw new IllegalStateException("Cannot consume reservation in state: " + status);
        }
        status = ReservationStatus.CONSUMED;
    }

    public void cancel() {
        if (status != ReservationStatus.ACTIVE) {
            throw new IllegalStateException("Cannot cancel reservation in state: " + status);
        }
        status = ReservationStatus.CANCELLED;
    }

    public void expire() {
        if (status != ReservationStatus.ACTIVE) {
            throw new IllegalStateException("Cannot expire reservation in state: " + status);
        }
        status = ReservationStatus.EXPIRED;
    }

    public ReservationId id() { return id; }
    public String productId() { return productId; }
    public String unit() { return unit; }
    public String locationCode() { return locationCode; }
    public double quantity() { return quantity; }
    public ReservationStatus status() { return status; }
    public Instant createdAt() { return createdAt; }
    public Instant expiresAt() { return expiresAt; }
    public String contextType() { return contextType; }
    public String contextId() { return contextId; }
    public boolean isActive() { return status == ReservationStatus.ACTIVE; }
}
