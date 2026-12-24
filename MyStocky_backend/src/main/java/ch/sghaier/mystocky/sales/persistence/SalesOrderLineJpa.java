package ch.sghaier.mystocky.sales.persistence;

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
@Table(name = "sales_order_lines", indexes = {
    @Index(name = "idx_sales_order_lines_order", columnList = "sales_order_id, line_order")
})
public class SalesOrderLineJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sales_order_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_sales_order_line_order"))
    private SalesOrderJpa salesOrder;

    @Column(name = "line_order", nullable = false)
    private int lineOrder;

    @Column(name = "product_id")
    private String productId;

    @Column(name = "unit")
    private String unit;

    @Column(name = "quantity", nullable = false)
    private double quantity;

    @Column(name = "reservation_id")
    private String reservationId;

    @Column(name = "fulfilled", nullable = false)
    private boolean fulfilled;

    public SalesOrderLineJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public SalesOrderJpa getSalesOrder() { return salesOrder; }
    public void setSalesOrder(SalesOrderJpa salesOrder) { this.salesOrder = salesOrder; }
    public int getLineOrder() { return lineOrder; }
    public void setLineOrder(int lineOrder) { this.lineOrder = lineOrder; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public double getQuantity() { return quantity; }
    public void setQuantity(double quantity) { this.quantity = quantity; }
    public String getReservationId() { return reservationId; }
    public void setReservationId(String reservationId) { this.reservationId = reservationId; }
    public boolean isFulfilled() { return fulfilled; }
    public void setFulfilled(boolean fulfilled) { this.fulfilled = fulfilled; }
}
