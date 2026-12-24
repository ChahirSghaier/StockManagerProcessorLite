package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Value object representing a cash movement within a POS cash session.
 * Has no independent identity or lifecycle — always belongs to a session.
 */
@Embeddable
public class CashMovement {

    @Column(name = "movement_id")
    private String movementId;

    @Column(name = "movement_type")
    private String type;

    @Column(name = "movement_amount", precision = 19, scale = 4)
    private BigDecimal amount;

    @Column(name = "movement_facture_id")
    private String factureId;

    @Column(name = "movement_reference")
    private String reference;

    @Column(name = "movement_created_at")
    private LocalDateTime createdAt;

    public CashMovement() {}

    public String getMovementId() { return movementId; }
    public void setMovementId(String movementId) { this.movementId = movementId; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getFactureId() { return factureId; }
    public void setFactureId(String factureId) { this.factureId = factureId; }

    public String getReference() { return reference; }
    public void setReference(String reference) { this.reference = reference; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
