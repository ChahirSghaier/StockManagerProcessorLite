package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "agent_daily_financial_facts")
public class AgentDailyFinancialFactJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate factDate;
    private String agentId;
    private String agentName;
    private Double revenueTtc;
    private Double revenueHt;
    private Double vatAmount;
    private Double costHt;
    private Double grossProfitHt;
    private Integer invoiceCount;
    private Integer paidInvoiceCount;
    private Integer returnCount;
    private Double productSoldQty;
    private Double expectedCash;
    private Double declaredCash;
    private Double cashDifference;
    private String cashStatus;
    private Double averageTicketTtc;
    private Double paymentRate;
    private Double marginRate;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public AgentDailyFinancialFactJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public LocalDate getFactDate() { return factDate; }
    public void setFactDate(LocalDate factDate) { this.factDate = factDate; }

    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }

    public String getAgentName() { return agentName; }
    public void setAgentName(String agentName) { this.agentName = agentName; }

    public Double getRevenueTtc() { return revenueTtc; }
    public void setRevenueTtc(Double revenueTtc) { this.revenueTtc = revenueTtc; }

    public Double getRevenueHt() { return revenueHt; }
    public void setRevenueHt(Double revenueHt) { this.revenueHt = revenueHt; }

    public Double getVatAmount() { return vatAmount; }
    public void setVatAmount(Double vatAmount) { this.vatAmount = vatAmount; }

    public Double getCostHt() { return costHt; }
    public void setCostHt(Double costHt) { this.costHt = costHt; }

    public Double getGrossProfitHt() { return grossProfitHt; }
    public void setGrossProfitHt(Double grossProfitHt) { this.grossProfitHt = grossProfitHt; }

    public Integer getInvoiceCount() { return invoiceCount; }
    public void setInvoiceCount(Integer invoiceCount) { this.invoiceCount = invoiceCount; }

    public Integer getPaidInvoiceCount() { return paidInvoiceCount; }
    public void setPaidInvoiceCount(Integer paidInvoiceCount) { this.paidInvoiceCount = paidInvoiceCount; }

    public Integer getReturnCount() { return returnCount; }
    public void setReturnCount(Integer returnCount) { this.returnCount = returnCount; }

    public Double getProductSoldQty() { return productSoldQty; }
    public void setProductSoldQty(Double productSoldQty) { this.productSoldQty = productSoldQty; }

    public Double getExpectedCash() { return expectedCash; }
    public void setExpectedCash(Double expectedCash) { this.expectedCash = expectedCash; }

    public Double getDeclaredCash() { return declaredCash; }
    public void setDeclaredCash(Double declaredCash) { this.declaredCash = declaredCash; }

    public Double getCashDifference() { return cashDifference; }
    public void setCashDifference(Double cashDifference) { this.cashDifference = cashDifference; }

    public String getCashStatus() { return cashStatus; }
    public void setCashStatus(String cashStatus) { this.cashStatus = cashStatus; }

    public Double getAverageTicketTtc() { return averageTicketTtc; }
    public void setAverageTicketTtc(Double averageTicketTtc) { this.averageTicketTtc = averageTicketTtc; }

    public Double getPaymentRate() { return paymentRate; }
    public void setPaymentRate(Double paymentRate) { this.paymentRate = paymentRate; }

    public Double getMarginRate() { return marginRate; }
    public void setMarginRate(Double marginRate) { this.marginRate = marginRate; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
