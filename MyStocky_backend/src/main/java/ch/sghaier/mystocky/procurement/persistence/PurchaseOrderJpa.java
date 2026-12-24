package ch.sghaier.mystocky.procurement.persistence;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import ch.sghaier.mystocky.shared.persistence.SqliteInstantTextConverter;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "purchase_orders")
public class PurchaseOrderJpa {

    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "supplier_id", length = 36)
    private String supplierId;

    @Column(name = "location_code")
    private String locationCode;

    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "created_at", nullable = false)
    @Convert(converter = SqliteInstantTextConverter.class)
    private Instant createdAt;

    @Column(name = "approved_at")
    @Convert(converter = SqliteInstantTextConverter.class)
    private Instant approvedAt;

    @Column(name = "closed_at")
    @Convert(converter = SqliteInstantTextConverter.class)
    private Instant closedAt;

    @Column(name = "created_by")
    private String createdBy;

    @OneToMany(mappedBy = "purchaseOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PurchaseOrderLineJpa> lines = new ArrayList<>();

    public PurchaseOrderJpa() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }

    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }

    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public List<PurchaseOrderLineJpa> getLines() { return lines; }
    public void setLines(List<PurchaseOrderLineJpa> lines) { this.lines = lines; }
}
