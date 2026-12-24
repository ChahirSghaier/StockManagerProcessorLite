package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import ch.sghaier.mystocky.shared.persistence.SqliteInstantTextConverter;

@Entity
@Table(name = "inventory_reservations")
public class ReservationJpa {

    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "product_id", nullable = false)
    private String productId;

    @Column(name = "unit", nullable = false)
    private String unit;

    @Column(name = "location_code", nullable = false)
    private String locationCode;

    @Column(name = "quantity", nullable = false)
    private Double quantity;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "created_at", nullable = false)
    @Convert(converter = SqliteInstantTextConverter.class)
    private Instant createdAt;

    @Column(name = "expires_at")
    @Convert(converter = SqliteInstantTextConverter.class)
    private Instant expiresAt;

    @Column(name = "context_type")
    private String contextType;

    @Column(name = "context_id")
    private String contextId;

    public ReservationJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }
    public Double getQuantity() { return quantity; }
    public void setQuantity(Double quantity) { this.quantity = quantity; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public String getContextType() { return contextType; }
    public void setContextType(String contextType) { this.contextType = contextType; }
    public String getContextId() { return contextId; }
    public void setContextId(String contextId) { this.contextId = contextId; }
}
