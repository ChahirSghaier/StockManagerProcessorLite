package ch.sghaier.mystocky.procurement.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "purchase_order_lines")
public class PurchaseOrderLineJpa {

    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "purchase_order_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_purchase_order_line_order"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private PurchaseOrderJpa purchaseOrder;

    @Column(name = "product_id", nullable = false)
    private String productId;

    @Column(name = "unit")
    private String unit;

    @Column(name = "ordered_quantity", nullable = false)
    private Double orderedQuantity;

    @Column(name = "received_quantity", nullable = false)
    private Double receivedQuantity;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "unit_price_ht", precision = 19, scale = 4)
    private BigDecimal unitPriceHT;

    @Column(name = "gross_ht", precision = 19, scale = 4)
    private BigDecimal grossHT;

    @Column(name = "discount_type")
    private String discountType;

    @Column(name = "discount_value", precision = 19, scale = 4)
    private BigDecimal discountValue;

    @Column(name = "discount_amount", precision = 19, scale = 4)
    private BigDecimal discountAmount;

    @Column(name = "net_ht", precision = 19, scale = 4)
    private BigDecimal netHT;

    @Column(name = "vat_applicable", nullable = false)
    private Boolean vatApplicable;

    @Column(name = "vat_rate", precision = 19, scale = 4)
    private BigDecimal vatRate;

    @Column(name = "vat_amount", precision = 19, scale = 4)
    private BigDecimal vatAmount;

    @Column(name = "total_ttc", precision = 19, scale = 4)
    private BigDecimal totalTTC;

    public PurchaseOrderLineJpa() {
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public PurchaseOrderJpa getPurchaseOrder() { return purchaseOrder; }
    public void setPurchaseOrder(PurchaseOrderJpa purchaseOrder) { this.purchaseOrder = purchaseOrder; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }

    public Double getOrderedQuantity() { return orderedQuantity; }
    public void setOrderedQuantity(Double orderedQuantity) { this.orderedQuantity = orderedQuantity; }

    public Double getReceivedQuantity() { return receivedQuantity; }
    public void setReceivedQuantity(Double receivedQuantity) { this.receivedQuantity = receivedQuantity; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public BigDecimal getUnitPriceHT() { return unitPriceHT; }
    public void setUnitPriceHT(BigDecimal unitPriceHT) { this.unitPriceHT = unitPriceHT; }

    public BigDecimal getGrossHT() { return grossHT; }
    public void setGrossHT(BigDecimal grossHT) { this.grossHT = grossHT; }

    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }

    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }

    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }

    public BigDecimal getNetHT() { return netHT; }
    public void setNetHT(BigDecimal netHT) { this.netHT = netHT; }

    public Boolean getVatApplicable() { return vatApplicable; }
    public void setVatApplicable(Boolean vatApplicable) { this.vatApplicable = vatApplicable; }

    public BigDecimal getVatRate() { return vatRate; }
    public void setVatRate(BigDecimal vatRate) { this.vatRate = vatRate; }

    public BigDecimal getVatAmount() { return vatAmount; }
    public void setVatAmount(BigDecimal vatAmount) { this.vatAmount = vatAmount; }

    public BigDecimal getTotalTTC() { return totalTTC; }
    public void setTotalTTC(BigDecimal totalTTC) { this.totalTTC = totalTTC; }
}
