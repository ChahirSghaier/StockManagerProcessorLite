package ch.sghaier.mystocky.services.stock.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "immediate_stock_transfer_operations")
public class ImmediateStockTransferOperationJpa {
    @Id
    @Column(name = "request_key", nullable = false, columnDefinition = "text")
    private String requestKey;

    @Column(name = "transfer_id", nullable = false, unique = true, length = 36)
    private String transferId;

    @Column(name = "payload_fingerprint", nullable = false, length = 64)
    private String payloadFingerprint;

    @Column(name = "response_payload", nullable = false, columnDefinition = "text")
    private String responsePayload;

    @Column(name = "created_at", nullable = false, columnDefinition = "text")
    private String createdAt;

    public String getRequestKey() { return requestKey; }
    public void setRequestKey(String requestKey) { this.requestKey = requestKey; }
    public String getTransferId() { return transferId; }
    public void setTransferId(String transferId) { this.transferId = transferId; }
    public String getPayloadFingerprint() { return payloadFingerprint; }
    public void setPayloadFingerprint(String payloadFingerprint) { this.payloadFingerprint = payloadFingerprint; }
    public String getResponsePayload() { return responsePayload; }
    public void setResponsePayload(String responsePayload) { this.responsePayload = responsePayload; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
}
