package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalDateTime;

@Entity
@Table(name = "customer_daily_sales_facts")
public class CustomerDailySalesFactJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate factDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", foreignKey = @ForeignKey(name = "fk_customer_daily_sales_fact_customer"))
    private CustomerJpa customer;
    private Double revenueTtc;
    private Double revenueHt;
    private Integer invoiceCount;
    private Integer paidInvoiceCount;
    private Double qtySold;
    private Double costHt;
    private Double grossProfitHt;
    private Double averageTicketTtc;
    private Double paymentRate;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public CustomerDailySalesFactJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public LocalDate getFactDate() { return factDate; }
    public void setFactDate(LocalDate factDate) { this.factDate = factDate; }

    public Long getCustomerId() { return customer != null ? customer.getId() : null; }
    public CustomerJpa getCustomer() { return customer; }
    public void setCustomer(CustomerJpa customer) { this.customer = customer; }

    public Double getRevenueTtc() { return revenueTtc; }
    public void setRevenueTtc(Double revenueTtc) { this.revenueTtc = revenueTtc; }

    public Double getRevenueHt() { return revenueHt; }
    public void setRevenueHt(Double revenueHt) { this.revenueHt = revenueHt; }

    public Integer getInvoiceCount() { return invoiceCount; }
    public void setInvoiceCount(Integer invoiceCount) { this.invoiceCount = invoiceCount; }

    public Integer getPaidInvoiceCount() { return paidInvoiceCount; }
    public void setPaidInvoiceCount(Integer paidInvoiceCount) { this.paidInvoiceCount = paidInvoiceCount; }

    public Double getQtySold() { return qtySold; }
    public void setQtySold(Double qtySold) { this.qtySold = qtySold; }

    public Double getCostHt() { return costHt; }
    public void setCostHt(Double costHt) { this.costHt = costHt; }

    public Double getGrossProfitHt() { return grossProfitHt; }
    public void setGrossProfitHt(Double grossProfitHt) { this.grossProfitHt = grossProfitHt; }

    public Double getAverageTicketTtc() { return averageTicketTtc; }
    public void setAverageTicketTtc(Double averageTicketTtc) { this.averageTicketTtc = averageTicketTtc; }

    public Double getPaymentRate() { return paymentRate; }
    public void setPaymentRate(Double paymentRate) { this.paymentRate = paymentRate; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
