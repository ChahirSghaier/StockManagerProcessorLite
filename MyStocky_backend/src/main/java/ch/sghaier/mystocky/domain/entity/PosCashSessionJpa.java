package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "pos_cash_sessions", indexes = {
    @Index(name = "idx_cash_session_agent_session", columnList = "agentId, sessionId", unique = true),
    @Index(name = "idx_cash_session_session_id", columnList = "sessionId"),
    @Index(name = "idx_cash_session_agent_id", columnList = "agentId"),
    @Index(name = "idx_cash_session_register", columnList = "cashRegisterId"),
    @Index(name = "idx_cash_session_status", columnList = "status"),
    @Index(name = "idx_cash_session_opened_at", columnList = "openedAt")
})
public class PosCashSessionJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String sessionId;

    @Column(nullable = false)
    private String agentId;

    private String cashRegisterId;
    private String cashRegisterCode;
    private String cashRegisterName;
    private String siteId;

    private String status;

    private LocalDateTime openedAt;
    private LocalDateTime closedAt;

    @Column(precision = 19, scale = 4)
    private BigDecimal openingCash;

    @Column(precision = 19, scale = 4)
    private BigDecimal countedCash;

    @Column(precision = 19, scale = 4)
    private BigDecimal expectedCash;

    @Column(precision = 19, scale = 4)
    private BigDecimal variance;

    private String closeNote;
    private String approvalStatus;
    private String approvalUserId;
    private LocalDateTime approvedAt;
    private LocalDateTime rejectedAt;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(
        name = "pos_cash_session_movements",
        joinColumns = @JoinColumn(name = "session_id")
    )
    @OrderColumn(name = "movement_order")
    private List<CashMovement> movements = new ArrayList<>();

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public PosCashSessionJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }

    public String getCashRegisterId() { return cashRegisterId; }
    public void setCashRegisterId(String v) { this.cashRegisterId = v; }

    public String getCashRegisterCode() { return cashRegisterCode; }
    public void setCashRegisterCode(String v) { this.cashRegisterCode = v; }

    public String getCashRegisterName() { return cashRegisterName; }
    public void setCashRegisterName(String v) { this.cashRegisterName = v; }

    public String getSiteId() { return siteId; }
    public void setSiteId(String siteId) { this.siteId = siteId; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getOpenedAt() { return openedAt; }
    public void setOpenedAt(LocalDateTime v) { this.openedAt = v; }

    public LocalDateTime getClosedAt() { return closedAt; }
    public void setClosedAt(LocalDateTime v) { this.closedAt = v; }

    public BigDecimal getOpeningCash() { return openingCash; }
    public void setOpeningCash(BigDecimal v) { this.openingCash = v; }

    public BigDecimal getCountedCash() { return countedCash; }
    public void setCountedCash(BigDecimal v) { this.countedCash = v; }

    public BigDecimal getExpectedCash() { return expectedCash; }
    public void setExpectedCash(BigDecimal v) { this.expectedCash = v; }

    public BigDecimal getVariance() { return variance; }
    public void setVariance(BigDecimal v) { this.variance = v; }

    public String getCloseNote() { return closeNote; }
    public void setCloseNote(String v) { this.closeNote = v; }

    public String getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(String v) { this.approvalStatus = v; }

    public String getApprovalUserId() { return approvalUserId; }
    public void setApprovalUserId(String v) { this.approvalUserId = v; }

    public LocalDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(LocalDateTime v) { this.approvedAt = v; }

    public LocalDateTime getRejectedAt() { return rejectedAt; }
    public void setRejectedAt(LocalDateTime v) { this.rejectedAt = v; }

    public List<CashMovement> getMovements() { return movements; }
    public void setMovements(List<CashMovement> movements) { this.movements = movements; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime v) { this.createdAt = v; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime v) { this.updatedAt = v; }
}
