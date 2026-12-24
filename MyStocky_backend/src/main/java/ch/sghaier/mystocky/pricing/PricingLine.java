package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;

public class PricingLine {

    private String id;
    private String invoiceId;
    private String productId;
    private String serviceCode;
    private InvoiceLineType type;
    private BigDecimal quantity;
    private BigDecimal unitPrice;
    private String discountType;
    private BigDecimal discountValue;

    public PricingLine() {}

    public PricingLine(String id, String invoiceId, String productId, String serviceCode,
                       InvoiceLineType type, BigDecimal quantity, BigDecimal unitPrice) {
        this.id = id;
        this.invoiceId = invoiceId;
        this.productId = productId;
        this.serviceCode = serviceCode;
        this.type = type;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getInvoiceId() { return invoiceId; }
    public void setInvoiceId(String invoiceId) { this.invoiceId = invoiceId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }
    public InvoiceLineType getType() { return type; }
    public void setType(InvoiceLineType type) { this.type = type; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }
}
