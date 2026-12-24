package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "stock_movements", indexes = {
    @Index(name = "idx_movements_product", columnList = "product_id"),
    @Index(name = "idx_movements_timestamp", columnList = "timestamp"),
    @Index(name = "idx_movements_from_location", columnList = "from_location_id"),
    @Index(name = "idx_movements_to_location", columnList = "to_location_id"),
    @Index(name = "idx_movements_reference_id", columnList = "referenceId"),
    @Index(name = "idx_movements_type", columnList = "type"),
    @Index(name = "idx_movements_product_timestamp", columnList = "product_id, timestamp"),
    @Index(name = "idx_movements_idempotency_key", columnList = "idempotencyKey", unique = true)
})
public class StockMovementJpa {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_stock_movement_product"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private ProductJpa product;

    @Column(name = "sku")
    private String sku;

    @Column(name = "unite", nullable = false)
    private String unite;

    @Column(name = "unit_code")
    private String unitCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "from_location_id", foreignKey = @ForeignKey(name = "fk_movement_from_location"))
    private StockLocationJpa fromLocation;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "to_location_id", foreignKey = @ForeignKey(name = "fk_movement_to_location"))
    private StockLocationJpa toLocation;

    @Column(name = "quantite", nullable = false)
    private Double quantite;

    @Column(name = "unite_saisie")
    private String uniteSaisie;

    @Column(name = "quantite_saisie")
    private Double quantiteSaisie;

    @Column(name = "quantite_convertie")
    private Double quantiteConvertie;

    @Column(name = "type", nullable = false)
    private String type;

    @Column(name = "origin")
    private String origin;

    @Column(name = "origin_type")
    private String originType;

    @Column(name = "origin_id")
    private String originId;

    @Column(name = "reference_id")
    private String referenceId;

    @Column(name = "reference_number")
    private String referenceNumber;

    @Column(name = "invoice_type")
    private String invoiceType;

    @Column(name = "invoice_nature")
    private String invoiceNature;

    @Column(name = "tva_applicable")
    private Boolean tvaApplicable;

    @Column(name = "taux_tva")
    private Double tauxTva;

    @Column(name = "transfer_id")
    private String transferId;

    @Column(name = "notes")
    private String notes;

    @Column(name = "idempotency_key", unique = true)
    private String idempotencyKey;

    @Column(name = "timestamp", nullable = false)
    private LocalDateTime timestamp;

    @Column(name = "user_id")
    private String userId;

    public StockMovementJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProductId() { return product != null ? product.getId() : null; }
    public ProductJpa getProduct() { return product; }
    public void setProduct(ProductJpa product) { this.product = product; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getUnite() { return unite; }
    public void setUnite(String unite) { this.unite = unite; }
    public String getUnitCode() { return unitCode; }
    public void setUnitCode(String unitCode) { this.unitCode = unitCode; }
    public StockLocationJpa getFromLocation() { return fromLocation; }
    public void setFromLocation(StockLocationJpa fromLocation) { this.fromLocation = fromLocation; }
    public StockLocationJpa getToLocation() { return toLocation; }
    public void setToLocation(StockLocationJpa toLocation) { this.toLocation = toLocation; }
    public Double getQuantite() { return quantite; }
    public void setQuantite(Double quantite) { this.quantite = quantite; }
    public String getUniteSaisie() { return uniteSaisie; }
    public void setUniteSaisie(String uniteSaisie) { this.uniteSaisie = uniteSaisie; }
    public Double getQuantiteSaisie() { return quantiteSaisie; }
    public void setQuantiteSaisie(Double quantiteSaisie) { this.quantiteSaisie = quantiteSaisie; }
    public Double getQuantiteConvertie() { return quantiteConvertie; }
    public void setQuantiteConvertie(Double quantiteConvertie) { this.quantiteConvertie = quantiteConvertie; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }
    public String getOriginType() { return originType; }
    public void setOriginType(String originType) { this.originType = originType; }
    public String getOriginId() { return originId; }
    public void setOriginId(String originId) { this.originId = originId; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public String getReferenceNumber() { return referenceNumber; }
    public void setReferenceNumber(String referenceNumber) { this.referenceNumber = referenceNumber; }
    public String getInvoiceType() { return invoiceType; }
    public void setInvoiceType(String invoiceType) { this.invoiceType = invoiceType; }
    public String getInvoiceNature() { return invoiceNature; }
    public void setInvoiceNature(String invoiceNature) { this.invoiceNature = invoiceNature; }
    public Boolean getTvaApplicable() { return tvaApplicable; }
    public void setTvaApplicable(Boolean tvaApplicable) { this.tvaApplicable = tvaApplicable; }
    public Double getTauxTva() { return tauxTva; }
    public void setTauxTva(Double tauxTva) { this.tauxTva = tauxTva; }
    public String getTransferId() { return transferId; }
    public void setTransferId(String transferId) { this.transferId = transferId; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    /** @deprecated use getFromLocation/getToLocation */
    @Deprecated public String getLocalisationSource() { return fromLocation != null ? fromLocation.getCode() : null; }
    /** @deprecated use getFromLocation/getToLocation */
    @Deprecated public String getLocalisationDestination() { return toLocation != null ? toLocation.getCode() : null; }
}
