package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "causal_edges", indexes = {
    @Index(name = "idx_causal_from", columnList = "fromMovementId"),
    @Index(name = "idx_causal_to", columnList = "toMovementId"),
    @Index(name = "idx_causal_relationship", columnList = "relationshipType"),
    @Index(name = "idx_causal_from_to", columnList = "fromMovementId, toMovementId", unique = true),
})
public class CausalEdgeJpa {

    @Id
    @Column(nullable = false)
    private String id;

    @Column(nullable = false)
    private String fromMovementId;

    @Column(nullable = false)
    private String toMovementId;

    @Column(nullable = false)
    private String relationshipType;

    @Column(columnDefinition = "TEXT")
    private String metadata;

    @Column(nullable = false)
    private LocalDateTime recordedAt;

    public CausalEdgeJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getFromMovementId() { return fromMovementId; }
    public void setFromMovementId(String fromMovementId) { this.fromMovementId = fromMovementId; }
    public String getToMovementId() { return toMovementId; }
    public void setToMovementId(String toMovementId) { this.toMovementId = toMovementId; }
    public String getRelationshipType() { return relationshipType; }
    public void setRelationshipType(String relationshipType) { this.relationshipType = relationshipType; }
    public String getMetadata() { return metadata; }
    public void setMetadata(String metadata) { this.metadata = metadata; }
    public LocalDateTime getRecordedAt() { return recordedAt; }
    public void setRecordedAt(LocalDateTime recordedAt) { this.recordedAt = recordedAt; }
}
