package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "inventory_session_lines")
public class InventorySessionLineJpa {

    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id", nullable = false)
    private InventorySessionJpa session;

    @Column(name = "product_id", nullable = false)
    private String productId;

    @Column(name = "location_code")
    private String locationCode;

    @Column(name = "unit", nullable = false)
    private String unit;

    @Column(name = "system_quantity")
    private Double systemQuantity;

    @Column(name = "expected_quantity")
    private Double expectedQuantity;

    @Column(name = "physical_quantity")
    private Double physicalQuantity;

    @Column(name = "counted_quantity")
    private Double countedQuantity;

    @Column(name = "variance")
    private Double variance;

    @Column(name = "difference")
    private Double difference;

    @Column(name = "reason")
    private String reason;

    @Column(name = "counted_at")
    private Instant countedAt;

    @Column(name = "counted_by")
    private String countedBy;

    @Column(name = "status", nullable = false)
    private String status;

    public InventorySessionLineJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public InventorySessionJpa getSession() { return session; }
    public void setSession(InventorySessionJpa session) { this.session = session; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public Double getSystemQuantity() { return systemQuantity; }
    public void setSystemQuantity(Double systemQuantity) { this.systemQuantity = systemQuantity; }
    public Double getExpectedQuantity() { return expectedQuantity; }
    public void setExpectedQuantity(Double expectedQuantity) { this.expectedQuantity = expectedQuantity; }
    public Double getPhysicalQuantity() { return physicalQuantity; }
    public void setPhysicalQuantity(Double physicalQuantity) { this.physicalQuantity = physicalQuantity; }
    public Double getCountedQuantity() { return countedQuantity; }
    public void setCountedQuantity(Double countedQuantity) { this.countedQuantity = countedQuantity; }
    public Double getVariance() { return variance; }
    public void setVariance(Double variance) { this.variance = variance; }
    public Double getDifference() { return difference; }
    public void setDifference(Double difference) { this.difference = difference; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Instant getCountedAt() { return countedAt; }
    public void setCountedAt(Instant countedAt) { this.countedAt = countedAt; }
    public String getCountedBy() { return countedBy; }
    public void setCountedBy(String countedBy) { this.countedBy = countedBy; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
