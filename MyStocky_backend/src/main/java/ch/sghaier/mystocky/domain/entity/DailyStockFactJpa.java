package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "daily_stock_facts")
public class DailyStockFactJpa {

    @Id
    private LocalDate factDate;

    private Double stockValueTtc;
    private Double stockValueHt;
    private Integer movementInQty;
    private Integer movementOutQty;
    private Integer lowStockProductCount;
    private Integer activeProductCount;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public DailyStockFactJpa() {}

    public LocalDate getFactDate() { return factDate; }
    public void setFactDate(LocalDate factDate) { this.factDate = factDate; }

    public Double getStockValueTtc() { return stockValueTtc; }
    public void setStockValueTtc(Double stockValueTtc) { this.stockValueTtc = stockValueTtc; }

    public Double getStockValueHt() { return stockValueHt; }
    public void setStockValueHt(Double stockValueHt) { this.stockValueHt = stockValueHt; }

    public Integer getMovementInQty() { return movementInQty; }
    public void setMovementInQty(Integer movementInQty) { this.movementInQty = movementInQty; }

    public Integer getMovementOutQty() { return movementOutQty; }
    public void setMovementOutQty(Integer movementOutQty) { this.movementOutQty = movementOutQty; }

    public Integer getLowStockProductCount() { return lowStockProductCount; }
    public void setLowStockProductCount(Integer lowStockProductCount) { this.lowStockProductCount = lowStockProductCount; }

    public Integer getActiveProductCount() { return activeProductCount; }
    public void setActiveProductCount(Integer activeProductCount) { this.activeProductCount = activeProductCount; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
