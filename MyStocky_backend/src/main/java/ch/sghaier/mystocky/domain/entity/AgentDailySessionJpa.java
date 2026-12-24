package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "agent_daily_sessions", indexes = {
    @Index(name = "idx_agent_date", columnList = "agentId, sessionDate", unique = true),
    @Index(name = "idx_session_status", columnList = "status"),
    @Index(name = "idx_session_date", columnList = "sessionDate"),
    @Index(name = "idx_presence_status", columnList = "presenceStatus")
})
public class AgentDailySessionJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String agentId;

    private String agentName;
    private String siteId;

    @Column(nullable = false)
    private LocalDate sessionDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SessionStatus status;

    private String presenceStatus;

    private Boolean autoClosed;
    private LocalDateTime preparedAt;
    private LocalDateTime expectedOpenAt;
    private LocalDateTime expectedCloseAt;
    private LocalDateTime openedAt;
    private LocalDateTime closedAt;

    private int salesInvoiceCount;
    private int paymentCount;
    private Double totalRevenue;
    private int returnCount;
    private int stockTransferCount;
    private Double totalSalesAmount;
    private Double totalReturnAmount;
    private int refundCount;
    private Double totalRefundAmount;
    private Double openingCash;
    private Double declaredCash;
    private Double cashDifference;
    private LocalDateTime firstActivityAt;
    private LocalDateTime lastActivityAt;
    private String closeNote;
    private String linkedCashSessionId;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public AgentDailySessionJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }

    public String getAgentName() { return agentName; }
    public void setAgentName(String agentName) { this.agentName = agentName; }

    public String getSiteId() { return siteId; }
    public void setSiteId(String siteId) { this.siteId = siteId; }

    public LocalDate getSessionDate() { return sessionDate; }
    public void setSessionDate(LocalDate sessionDate) { this.sessionDate = sessionDate; }

    public SessionStatus getStatus() { return status; }
    public void setStatus(SessionStatus status) { this.status = status; }

    public String getPresenceStatus() { return presenceStatus; }
    public void setPresenceStatus(String presenceStatus) { this.presenceStatus = presenceStatus; }

    public Boolean getAutoClosed() { return autoClosed; }
    public void setAutoClosed(Boolean autoClosed) { this.autoClosed = autoClosed; }

    public LocalDateTime getPreparedAt() { return preparedAt; }
    public void setPreparedAt(LocalDateTime preparedAt) { this.preparedAt = preparedAt; }

    public LocalDateTime getExpectedOpenAt() { return expectedOpenAt; }
    public void setExpectedOpenAt(LocalDateTime expectedOpenAt) { this.expectedOpenAt = expectedOpenAt; }

    public LocalDateTime getExpectedCloseAt() { return expectedCloseAt; }
    public void setExpectedCloseAt(LocalDateTime expectedCloseAt) { this.expectedCloseAt = expectedCloseAt; }

    public LocalDateTime getOpenedAt() { return openedAt; }
    public void setOpenedAt(LocalDateTime openedAt) { this.openedAt = openedAt; }

    public LocalDateTime getClosedAt() { return closedAt; }
    public void setClosedAt(LocalDateTime closedAt) { this.closedAt = closedAt; }

    public int getSalesInvoiceCount() { return salesInvoiceCount; }
    public void setSalesInvoiceCount(int salesInvoiceCount) { this.salesInvoiceCount = salesInvoiceCount; }

    public int getPaymentCount() { return paymentCount; }
    public void setPaymentCount(int paymentCount) { this.paymentCount = paymentCount; }

    public Double getTotalRevenue() { return totalRevenue; }
    public void setTotalRevenue(Double totalRevenue) { this.totalRevenue = totalRevenue; }

    public int getReturnCount() { return returnCount; }
    public void setReturnCount(int returnCount) { this.returnCount = returnCount; }

    public int getStockTransferCount() { return stockTransferCount; }
    public void setStockTransferCount(int stockTransferCount) { this.stockTransferCount = stockTransferCount; }

    public Double getTotalSalesAmount() { return totalSalesAmount; }
    public void setTotalSalesAmount(Double totalSalesAmount) { this.totalSalesAmount = totalSalesAmount; }

    public Double getTotalReturnAmount() { return totalReturnAmount; }
    public void setTotalReturnAmount(Double totalReturnAmount) { this.totalReturnAmount = totalReturnAmount; }

    public int getRefundCount() { return refundCount; }
    public void setRefundCount(int refundCount) { this.refundCount = refundCount; }

    public Double getTotalRefundAmount() { return totalRefundAmount; }
    public void setTotalRefundAmount(Double totalRefundAmount) { this.totalRefundAmount = totalRefundAmount; }

    public Double getOpeningCash() { return openingCash; }
    public void setOpeningCash(Double openingCash) { this.openingCash = openingCash; }

    public Double getDeclaredCash() { return declaredCash; }
    public void setDeclaredCash(Double declaredCash) { this.declaredCash = declaredCash; }

    public Double getCashDifference() { return cashDifference; }
    public void setCashDifference(Double cashDifference) { this.cashDifference = cashDifference; }

    public LocalDateTime getFirstActivityAt() { return firstActivityAt; }
    public void setFirstActivityAt(LocalDateTime firstActivityAt) { this.firstActivityAt = firstActivityAt; }

    public LocalDateTime getLastActivityAt() { return lastActivityAt; }
    public void setLastActivityAt(LocalDateTime lastActivityAt) { this.lastActivityAt = lastActivityAt; }

    public String getCloseNote() { return closeNote; }
    public void setCloseNote(String closeNote) { this.closeNote = closeNote; }

    public String getLinkedCashSessionId() { return linkedCashSessionId; }
    public void setLinkedCashSessionId(String linkedCashSessionId) { this.linkedCashSessionId = linkedCashSessionId; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
