package ch.sghaier.mystocky.transfer.persistence;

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
@Table(name = "transfer_orders", indexes = {
    @Index(name = "idx_transfer_orders_status_created", columnList = "status, created_at"),
    @Index(name = "idx_transfer_orders_source_created", columnList = "source_location_code, created_at"),
    @Index(name = "idx_transfer_orders_destination_created", columnList = "destination_location_code, created_at")
})
public class TransferOrderJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "source_location_code")
    private String sourceLocationCode;

    @Column(name = "destination_location_code")
    private String destinationLocationCode;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "created_at", nullable = false, length = 30)
    private String createdAt;

    @Column(name = "executed_at", length = 30)
    private String executedAt;

    @Column(name = "created_by")
    private String createdBy;

    @OneToMany(mappedBy = "transferOrder", fetch = FetchType.LAZY, cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineOrder ASC")
    private List<TransferOrderLineJpa> lines = new ArrayList<>();

    public TransferOrderJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSourceLocationCode() { return sourceLocationCode; }
    public void setSourceLocationCode(String sourceLocationCode) { this.sourceLocationCode = sourceLocationCode; }
    public String getDestinationLocationCode() { return destinationLocationCode; }
    public void setDestinationLocationCode(String destinationLocationCode) { this.destinationLocationCode = destinationLocationCode; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getExecutedAt() { return executedAt; }
    public void setExecutedAt(String executedAt) { this.executedAt = executedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public List<TransferOrderLineJpa> getLines() { return lines; }
    public void setLines(List<TransferOrderLineJpa> lines) { this.lines = lines; }
}
