package ch.sghaier.mystocky.returns.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.CascadeType;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "return_orders", indexes = {
    @Index(name = "idx_return_orders_status_created", columnList = "status, created_at"),
    @Index(name = "idx_return_orders_location_created", columnList = "location_code, created_at")
})
public class ReturnOrderJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "direction", nullable = false, length = 32)
    private String direction;

    @Column(name = "location_code")
    private String locationCode;

    @Column(name = "created_at", nullable = false, length = 30)
    private String createdAt;

    @Column(name = "completed_at", length = 30)
    private String completedAt;

    @Column(name = "created_by")
    private String createdBy;

    @OneToMany(mappedBy = "returnOrder", fetch = FetchType.LAZY, cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineOrder ASC")
    private List<ReturnOrderLineJpa> lines = new ArrayList<>();

    public ReturnOrderJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getDirection() { return direction; }
    public void setDirection(String direction) { this.direction = direction; }
    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getCompletedAt() { return completedAt; }
    public void setCompletedAt(String completedAt) { this.completedAt = completedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public List<ReturnOrderLineJpa> getLines() { return lines; }
    public void setLines(List<ReturnOrderLineJpa> lines) { this.lines = lines; }
}
