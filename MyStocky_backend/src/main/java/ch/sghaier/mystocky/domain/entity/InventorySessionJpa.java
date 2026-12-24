package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "inventory_sessions")
public class InventorySessionJpa {

    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "session_number", nullable = false)
    private String sessionNumber;

    @Column(name = "location_code", nullable = false)
    private String locationCode;

    @Column(name = "scope", nullable = false)
    private String scope;

    @Column(name = "scope_location_code")
    private String scopeLocationCode;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancel_reason")
    private String cancelReason;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "created_by", nullable = false)
    private String createdBy;

    @Column(name = "total_expected")
    private Double totalExpected;

    @Column(name = "total_counted")
    private Double totalCounted;

    @Column(name = "total_difference")
    private Double totalDifference;

    @Column(name = "notes")
    private String notes;

    @Version
    @Column(name = "version")
    private Long version;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @OneToMany(mappedBy = "session", fetch = FetchType.LAZY, cascade = CascadeType.ALL, orphanRemoval = true)
    private List<InventorySessionLineJpa> lines = new ArrayList<>();

    public InventorySessionJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSessionNumber() { return sessionNumber; }
    public void setSessionNumber(String sessionNumber) { this.sessionNumber = sessionNumber; }
    public String getLocationCode() { return locationCode; }
    public void setLocationCode(String locationCode) { this.locationCode = locationCode; }
    public String getScope() { return scope; }
    public void setScope(String scope) { this.scope = scope; }
    public String getScopeLocationCode() { return scopeLocationCode; }
    public void setScopeLocationCode(String scopeLocationCode) { this.scopeLocationCode = scopeLocationCode; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public Instant getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(Instant cancelledAt) { this.cancelledAt = cancelledAt; }
    public String getCancelReason() { return cancelReason; }
    public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }
    public Instant getClosedAt() { return closedAt; }
    public void setClosedAt(Instant closedAt) { this.closedAt = closedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Double getTotalExpected() { return totalExpected; }
    public void setTotalExpected(Double totalExpected) { this.totalExpected = totalExpected; }
    public Double getTotalCounted() { return totalCounted; }
    public void setTotalCounted(Double totalCounted) { this.totalCounted = totalCounted; }
    public Double getTotalDifference() { return totalDifference; }
    public void setTotalDifference(Double totalDifference) { this.totalDifference = totalDifference; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public List<InventorySessionLineJpa> getLines() { return lines; }
    public void setLines(List<InventorySessionLineJpa> lines) { this.lines = lines; }
}
