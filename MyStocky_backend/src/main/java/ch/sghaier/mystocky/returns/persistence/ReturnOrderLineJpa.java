package ch.sghaier.mystocky.returns.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "return_order_lines", indexes = {
    @Index(name = "idx_return_order_lines_order", columnList = "return_order_id, line_order")
})
public class ReturnOrderLineJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "return_order_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_return_order_line_order"))
    private ReturnOrderJpa returnOrder;

    @Column(name = "line_order", nullable = false)
    private int lineOrder;

    @Column(name = "product_id")
    private String productId;

    @Column(name = "unit")
    private String unit;

    @Column(name = "quantity", nullable = false)
    private double quantity;

    @Column(name = "original_movement_id")
    private String originalMovementId;

    @Column(name = "source_invoice_return_id")
    private String sourceInvoiceReturnId;

    @Column(name = "reason")
    private String reason;

    public ReturnOrderLineJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public ReturnOrderJpa getReturnOrder() { return returnOrder; }
    public void setReturnOrder(ReturnOrderJpa returnOrder) { this.returnOrder = returnOrder; }
    public int getLineOrder() { return lineOrder; }
    public void setLineOrder(int lineOrder) { this.lineOrder = lineOrder; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public double getQuantity() { return quantity; }
    public void setQuantity(double quantity) { this.quantity = quantity; }
    public String getOriginalMovementId() { return originalMovementId; }
    public void setOriginalMovementId(String originalMovementId) { this.originalMovementId = originalMovementId; }
    public String getSourceInvoiceReturnId() { return sourceInvoiceReturnId; }
    public void setSourceInvoiceReturnId(String sourceInvoiceReturnId) { this.sourceInvoiceReturnId = sourceInvoiceReturnId; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
