package ch.sghaier.mystocky.stock.internal.jpa;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "stock_initialization_operations")
public class StockInitializationOperationJpa {
    @Id
    @Column(name = "request_key", nullable = false, columnDefinition = "text")
    private String requestKey;

    @Column(name = "payload_fingerprint", nullable = false, length = 64)
    private String payloadFingerprint;

    @Column(name = "response_payload", nullable = false, columnDefinition = "text")
    private String responsePayload;

    @Column(name = "movement_id", nullable = false, unique = true, length = 36)
    private String movementId;

    @Column(name = "created_at", nullable = false, columnDefinition = "text")
    private String createdAt;

    public String getRequestKey() { return requestKey; }
    public void setRequestKey(String requestKey) { this.requestKey = requestKey; }
    public String getPayloadFingerprint() { return payloadFingerprint; }
    public void setPayloadFingerprint(String payloadFingerprint) { this.payloadFingerprint = payloadFingerprint; }
    public String getResponsePayload() { return responsePayload; }
    public void setResponsePayload(String responsePayload) { this.responsePayload = responsePayload; }
    public String getMovementId() { return movementId; }
    public void setMovementId(String movementId) { this.movementId = movementId; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
