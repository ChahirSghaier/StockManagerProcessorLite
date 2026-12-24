package ch.sghaier.mystocky.transfer.persistence;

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
@Table(name = "transfer_order_lines", indexes = {
    @Index(name = "idx_transfer_order_lines_order", columnList = "transfer_order_id, line_order")
})
public class TransferOrderLineJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "transfer_order_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_transfer_order_line_order"))
    private TransferOrderJpa transferOrder;

    @Column(name = "line_order", nullable = false)
    private int lineOrder;

    @Column(name = "product_id")
    private String productId;

    @Column(name = "unit")
    private String unit;

    @Column(name = "quantity", nullable = false)
    private double quantity;

    public TransferOrderLineJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public TransferOrderJpa getTransferOrder() { return transferOrder; }
    public void setTransferOrder(TransferOrderJpa transferOrder) { this.transferOrder = transferOrder; }
    public int getLineOrder() { return lineOrder; }
    public void setLineOrder(int lineOrder) { this.lineOrder = lineOrder; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public double getQuantity() { return quantity; }
    public void setQuantity(double quantity) { this.quantity = quantity; }
}
