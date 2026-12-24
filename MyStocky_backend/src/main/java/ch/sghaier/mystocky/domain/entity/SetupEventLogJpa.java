package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "setup_event_logs")
public class SetupEventLogJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String step;

    @Column(nullable = false)
    private LocalDateTime timestamp;

    private String payloadHash;
    private String result;
    private String source;
    private String errorMessage;
    private LocalDateTime createdAt;

    public SetupEventLogJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getStep() { return step; }
    public void setStep(String step) { this.step = step; }
    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }
    public String getPayloadHash() { return payloadHash; }
    public void setPayloadHash(String payloadHash) { this.payloadHash = payloadHash; }
    public String getResult() { return result; }
    public void setResult(String result) { this.result = result; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
