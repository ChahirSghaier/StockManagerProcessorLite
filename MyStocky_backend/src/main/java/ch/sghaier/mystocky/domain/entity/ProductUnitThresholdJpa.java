package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;

@Entity
@Table(name = "product_unit_thresholds")
@IdClass(ProductUnitThresholdJpa.ThresholdId.class)
public class ProductUnitThresholdJpa {

    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_threshold_product"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private ProductJpa product;

    @Id
    @Column(name = "unit", nullable = false)
    private String unit;

    @Column(name = "quantite_min")
    private BigDecimal quantiteMin;

    @Column(name = "quantite_max")
    private BigDecimal quantiteMax;

    @Column(name = "notes")
    private String notes;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public ProductUnitThresholdJpa() {}

    public ProductJpa getProduct() { return product; }
    public void setProduct(ProductJpa product) { this.product = product; }
    public String getProductId() { return product != null ? product.getId() : null; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public BigDecimal getQuantiteMin() { return quantiteMin; }
    public void setQuantiteMin(BigDecimal quantiteMin) { this.quantiteMin = quantiteMin; }
    public BigDecimal getQuantiteMax() { return quantiteMax; }
    public void setQuantiteMax(BigDecimal quantiteMax) { this.quantiteMax = quantiteMax; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public static class ThresholdId implements Serializable {
        private ProductJpa product;
        private String unit;

        public ThresholdId() {}

        public ProductJpa getProduct() { return product; }
        public void setProduct(ProductJpa product) { this.product = product; }

        public String getUnit() { return unit; }
        public void setUnit(String unit) { this.unit = unit; }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof ThresholdId that)) return false;
            return Objects.equals(product, that.product) && Objects.equals(unit, that.unit);
        }

        @Override
        public int hashCode() {
            return Objects.hash(product, unit);
        }
    }
}
