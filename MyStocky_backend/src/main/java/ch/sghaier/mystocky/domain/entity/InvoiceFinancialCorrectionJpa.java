package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "invoice_financial_corrections")
public class InvoiceFinancialCorrectionJpa {
    @Id
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_invoice_financial_correction_invoice"))
    private InvoiceJpa invoice;

    @Column(name = "amount_before", nullable = false, columnDefinition = "text")
    private String amountBefore;

    @Column(name = "amount_after", nullable = false, columnDefinition = "text")
    private String amountAfter;

    @Column(name = "paid_amount_at_correction", nullable = false, columnDefinition = "text")
    private String paidAmountAtCorrection;

    @Column(name = "balance_before", nullable = false, columnDefinition = "text")
    private String balanceBefore;

    @Column(name = "balance_after", nullable = false, columnDefinition = "text")
    private String balanceAfter;

    @Column(name = "actor_id", nullable = false)
    private String actorId;

    @Column(nullable = false, columnDefinition = "text")
    private String reason;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public InvoiceFinancialCorrectionJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public InvoiceJpa getInvoice() { return invoice; }
    public void setInvoice(InvoiceJpa invoice) { this.invoice = invoice; }
    public String getAmountBefore() { return amountBefore; }
    public void setAmountBefore(String amountBefore) { this.amountBefore = amountBefore; }
    public String getAmountAfter() { return amountAfter; }
    public void setAmountAfter(String amountAfter) { this.amountAfter = amountAfter; }
    public String getPaidAmountAtCorrection() { return paidAmountAtCorrection; }
    public void setPaidAmountAtCorrection(String paidAmountAtCorrection) { this.paidAmountAtCorrection = paidAmountAtCorrection; }
    public String getBalanceBefore() { return balanceBefore; }
    public void setBalanceBefore(String balanceBefore) { this.balanceBefore = balanceBefore; }
    public String getBalanceAfter() { return balanceAfter; }
    public void setBalanceAfter(String balanceAfter) { this.balanceAfter = balanceAfter; }
    public String getActorId() { return actorId; }
    public void setActorId(String actorId) { this.actorId = actorId; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
