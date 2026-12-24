package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "pricing_audit_logs")
public class PricingAuditLogJpa {

    @Id
    private String id;

    private String traceId;
    private String invoiceId;
    private String lineId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", foreignKey = @ForeignKey(name = "fk_pricing_audit_log_product"))
    private ProductJpa product;
    private String serviceCode;
    private String lineType;
    private Double actualUnitPrice;
    private Double computedUnitPrice;
    private Double actualTotal;
    private Double computedTotal;
    private String pricingSource;
    private String ruleCode;

    @Column(columnDefinition = "TEXT")
    private String inputContext;

    private Boolean divergent;
    private Double driftAmount;
    private Double driftPercent;
    private String discountType;
    private Double discountValue;
    private Double discountAmount;

    @Column(columnDefinition = "TEXT")
    private String divergenceReason;

    @Column(columnDefinition = "TEXT")
    private String stageTrace;

    private String engineVersion;
    private LocalDateTime computedAt;

    public PricingAuditLogJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTraceId() { return traceId; }
    public void setTraceId(String traceId) { this.traceId = traceId; }
    public String getInvoiceId() { return invoiceId; }
    public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getLineId() { return lineId; }
    public void setLineId(String lineId) { this.lineId = lineId; }
    public String getProductId() { return product != null ? product.getId() : null; }
    public ProductJpa getProduct() { return product; }
    public void setProduct(ProductJpa product) { this.product = product; }
    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }
    public String getLineType() { return lineType; }
    public void setLineType(String lineType) { this.lineType = lineType; }
    public Double getActualUnitPrice() { return actualUnitPrice; }
    public void setActualUnitPrice(Double actualUnitPrice) { this.actualUnitPrice = actualUnitPrice; }
    public Double getComputedUnitPrice() { return computedUnitPrice; }
    public void setComputedUnitPrice(Double computedUnitPrice) { this.computedUnitPrice = computedUnitPrice; }
    public Double getActualTotal() { return actualTotal; }
    public void setActualTotal(Double actualTotal) { this.actualTotal = actualTotal; }
    public Double getComputedTotal() { return computedTotal; }
    public void setComputedTotal(Double computedTotal) { this.computedTotal = computedTotal; }
    public String getPricingSource() { return pricingSource; }
    public void setPricingSource(String pricingSource) { this.pricingSource = pricingSource; }
    public String getRuleCode() { return ruleCode; }
    public void setRuleCode(String ruleCode) { this.ruleCode = ruleCode; }
    public String getInputContext() { return inputContext; }
    public void setInputContext(String inputContext) { this.inputContext = inputContext; }
    public Boolean getDivergent() { return divergent; }
    public void setDivergent(Boolean divergent) { this.divergent = divergent; }
    public Double getDriftAmount() { return driftAmount; }
    public void setDriftAmount(Double driftAmount) { this.driftAmount = driftAmount; }
    public Double getDriftPercent() { return driftPercent; }
    public void setDriftPercent(Double driftPercent) { this.driftPercent = driftPercent; }
    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }
    public Double getDiscountValue() { return discountValue; }
    public void setDiscountValue(Double discountValue) { this.discountValue = discountValue; }
    public Double getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }
    public String getDivergenceReason() { return divergenceReason; }
    public void setDivergenceReason(String divergenceReason) { this.divergenceReason = divergenceReason; }
    public String getStageTrace() { return stageTrace; }
    public void setStageTrace(String stageTrace) { this.stageTrace = stageTrace; }
    public String getEngineVersion() { return engineVersion; }
    public void setEngineVersion(String engineVersion) { this.engineVersion = engineVersion; }
    public LocalDateTime getComputedAt() { return computedAt; }
    public void setComputedAt(LocalDateTime computedAt) { this.computedAt = computedAt; }
}
