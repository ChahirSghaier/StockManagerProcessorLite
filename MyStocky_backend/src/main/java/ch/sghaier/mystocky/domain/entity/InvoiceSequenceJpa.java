package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "invoice_sequences")
public class InvoiceSequenceJpa {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false)
    private Long lastValue;

    private LocalDateTime updatedAt;

    public InvoiceSequenceJpa() {}

    public InvoiceSequenceJpa(String id, Long lastValue, LocalDateTime updatedAt) {
        this.id = id;
        this.lastValue = lastValue;
        this.updatedAt = updatedAt;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public Long getLastValue() { return lastValue; }
    public void setLastValue(Long lastValue) { this.lastValue = lastValue; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
