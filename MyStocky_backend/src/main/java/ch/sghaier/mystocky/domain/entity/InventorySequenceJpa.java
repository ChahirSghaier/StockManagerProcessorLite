package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "inventory_sequences")
public class InventorySequenceJpa {

    @Id
    @Column(name = "id", nullable = false, length = 64)
    private String id;

    @Column(name = "last_value", nullable = false)
    private Long lastValue;

    @Column(name = "updated_at")
    private Instant updatedAt;

    public InventorySequenceJpa() {}

    public InventorySequenceJpa(String id, Long lastValue) {
        this.id = id;
        this.lastValue = lastValue;
        this.updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public Long getLastValue() { return lastValue; }
    public void setLastValue(Long lastValue) { this.lastValue = lastValue; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
