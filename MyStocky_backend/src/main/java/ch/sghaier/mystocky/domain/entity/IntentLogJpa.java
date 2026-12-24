package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "intent_logs", indexes = {
    @Index(name = "idx_intent_kind", columnList = "kind"),
    @Index(name = "idx_intent_correlation", columnList = "correlationId", unique = true),
    @Index(name = "idx_intent_emitted", columnList = "emittedAt"),
    @Index(name = "idx_intent_user", columnList = "userId"),
    @Index(name = "idx_intent_source", columnList = "source"),
})
public class IntentLogJpa {

    @Id
    @Column(nullable = false)
    private String id;

    @Column(nullable = false)
    private String kind;

    @Column(nullable = false, unique = true)
    private String correlationId;

    private String source;
    private String userId;
    @Column(name = "location_scope")
    private String locationScope;

    @Column(columnDefinition = "TEXT")
    private String payload;

    @Column(columnDefinition = "TEXT")
    private String result;

    @Column(nullable = false)
    private boolean success;

    private Long durationMs;

    @Column(nullable = false)
    private LocalDateTime emittedAt;

    private LocalDateTime completedAt;

    public IntentLogJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public String getCorrelationId() { return correlationId; }
    public void setCorrelationId(String correlationId) { this.correlationId = correlationId; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getLocationScope() { return locationScope; }
    public void setLocationScope(String locationScope) { this.locationScope = locationScope; }
    public String getPayload() { return payload; }
    public void setPayload(String payload) { this.payload = payload; }
    public String getResult() { return result; }
    public void setResult(String result) { this.result = result; }
    public boolean isSuccess() { return success; }
    public void setSuccess(boolean success) { this.success = success; }
    public Long getDurationMs() { return durationMs; }
    public void setDurationMs(Long durationMs) { this.durationMs = durationMs; }
    public LocalDateTime getEmittedAt() { return emittedAt; }
    public void setEmittedAt(LocalDateTime emittedAt) { this.emittedAt = emittedAt; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
}
