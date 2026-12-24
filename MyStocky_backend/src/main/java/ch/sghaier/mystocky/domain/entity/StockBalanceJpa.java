package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.time.LocalDateTime;

@Entity
@Table(name = "stock_balances", uniqueConstraints = @UniqueConstraint(columnNames = {"product_id", "location_id"}), indexes = {
    @Index(name = "idx_balances_product", columnList = "product_id"),
    @Index(name = "idx_balances_location", columnList = "location_id"),
    @Index(name = "idx_balances_product_location", columnList = "product_id, location_id")
})
public class StockBalanceJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_stock_balance_product"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private ProductJpa product;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_stock_balance_location"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private StockLocationJpa location;

    @Column(name = "base_unit", nullable = false)
    private String baseUnit = "piece";

    @Column(name = "current_quantity", nullable = false)
    private Double currentQuantity = 0.0;

    @Column(name = "reserved_quantity")
    private Double reservedQuantity = 0.0;

    @Column(name = "last_movement_timestamp")
    private LocalDateTime lastMovementTimestamp;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public StockBalanceJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getProductId() { return product != null ? product.getId() : null; }
    public ProductJpa getProduct() { return product; }
    public void setProduct(ProductJpa product) { this.product = product; }
    public StockLocationJpa getLocation() { return location; }
    public void setLocation(StockLocationJpa location) { this.location = location; }
    public String getBaseUnit() { return baseUnit; }
    public void setBaseUnit(String baseUnit) { this.baseUnit = baseUnit; }
    public Double getCurrentQuantity() { return currentQuantity; }
    public void setCurrentQuantity(Double currentQuantity) { this.currentQuantity = currentQuantity; }
    public Double getReservedQuantity() { return reservedQuantity; }
    public void setReservedQuantity(Double reservedQuantity) { this.reservedQuantity = reservedQuantity; }
    public LocalDateTime getLastMovementTimestamp() { return lastMovementTimestamp; }
    public void setLastMovementTimestamp(LocalDateTime lastMovementTimestamp) { this.lastMovementTimestamp = lastMovementTimestamp; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public String getLocationCode() { return location != null ? location.getCode() : null; }
}
