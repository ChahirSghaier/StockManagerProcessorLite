package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "daily_financial_facts")
public class DailyFinancialFactJpa {

    @Id
    private LocalDate factDate;

    private Double revenueTtc;
    private Double revenueHt;
    private Double vatAmount;
    private Double costHt;
    private Double grossProfitHt;
    private Integer invoiceCount;
    private Integer paidInvoiceCount;
    private Double averageTicketTtc;
    private Double paymentRate;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public DailyFinancialFactJpa() {}

    public LocalDate getFactDate() { return factDate; }
    public void setFactDate(LocalDate factDate) { this.factDate = factDate; }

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

    public Double getAverageTicketTtc() { return averageTicketTtc; }
    public void setAverageTicketTtc(Double averageTicketTtc) { this.averageTicketTtc = averageTicketTtc; }

    public Double getPaymentRate() { return paymentRate; }
    public void setPaymentRate(Double paymentRate) { this.paymentRate = paymentRate; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
