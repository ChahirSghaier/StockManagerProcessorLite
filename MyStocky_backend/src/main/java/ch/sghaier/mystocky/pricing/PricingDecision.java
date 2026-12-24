package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

public class PricingDecision {

    private String id;
    private String invoiceId;
    private String lineId;
    private String productId;
    private String serviceCode;
    private InvoiceLineType type;
    private BigDecimal unitPrice;
    private BigDecimal quantity;
    private BigDecimal total;
    private PricingSource source;
    private String ruleCode;
    private Map<String, Object> context;
    private LocalDateTime computedAt;
    private String engineVersion;
    private String discountType;
    private BigDecimal discountValue;
    private BigDecimal discountAmount;
    private Map<String, Map<String, Object>> stageTrace;

    public static PricingDecision empty() {
        PricingDecision d = new PricingDecision();
        d.source = PricingSource.FALLBACK;
        d.unitPrice = BigDecimal.ZERO;
        d.total = BigDecimal.ZERO;
        d.computedAt = LocalDateTime.now();
        d.engineVersion = "kernel-1.0";
        d.stageTrace = new LinkedHashMap<>();
        return d;
    }

    public void trace(PricingStage stage, String type, Object input, Object output, String ruleId, String reason) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("type", type);
        entry.put("input", input);
        entry.put("output", output);
        entry.put("ruleId", ruleId);
        entry.put("reason", reason);
        stageTrace.put(stage.name(), entry);
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getInvoiceId() { return invoiceId; }
    public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getLineId() { return lineId; }
    public void setLineId(String lineId) { this.lineId = lineId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }
    public InvoiceLineType getType() { return type; }
    public void setType(InvoiceLineType type) { this.type = type; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public BigDecimal getTotal() { return total; }
    public void setTotal(BigDecimal total) { this.total = total; }
    public PricingSource getSource() { return source; }
    public void setSource(PricingSource source) { this.source = source; }
    public String getRuleCode() { return ruleCode; }
    public void setRuleCode(String ruleCode) { this.ruleCode = ruleCode; }
    public Map<String, Object> getContext() { return context; }
    public void setContext(Map<String, Object> context) { this.context = context; }
    public LocalDateTime getComputedAt() { return computedAt; }
    public void setComputedAt(LocalDateTime computedAt) { this.computedAt = computedAt; }
    public String getEngineVersion() { return engineVersion; }
    public void setEngineVersion(String engineVersion) { this.engineVersion = engineVersion; }
    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public Map<String, Map<String, Object>> getStageTrace() { return stageTrace; }
    public void setStageTrace(Map<String, Map<String, Object>> stageTrace) { this.stageTrace = stageTrace; }
}
