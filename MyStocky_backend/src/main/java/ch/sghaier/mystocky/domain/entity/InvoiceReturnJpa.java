package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "invoice_returns")
public class InvoiceReturnJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "return_id", unique = true)
    private String returnId;

    @Column(name = "line_index")
    private Integer lineIndex;

    @Column(name = "stock_movement_id")
    private String stockMovementId;

    @Column(name = "cancellation_movement_id")
    private String cancellationMovementId;

    @Column(name = "stock_movement_applied", nullable = false)
    private Boolean stockMovementApplied = Boolean.TRUE;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_invoice_return_invoice"))
    private InvoiceJpa invoice;

    private String productId;

    private String serviceCode;

    private String nomProduit;

    private String unite;

    private Double quantite;

    private String localisation;

    private Double prixUnitaire;

    @Column(name = "prix_unitaire_exact", columnDefinition = "text")
    private String prixUnitaireExact;

    private Double montantHtRetour;

    @Column(name = "montant_ht_retour_exact", columnDefinition = "text")
    private String montantHtRetourExact;

    private Double montantTvaRetour;

    @Column(name = "montant_tva_retour_exact", columnDefinition = "text")
    private String montantTvaRetourExact;

    private Double montantTtcRetour;

    @Column(name = "montant_ttc_retour_exact", columnDefinition = "text")
    private String montantTtcRetourExact;

    private Boolean tvaApplicable;

    private Double tauxTva;

    private Boolean prixTtcSaisi;

    private String avoirNumero;

    private Double montantAvoir;

    @Column(name = "montant_avoir_exact", columnDefinition = "text")
    private String montantAvoirExact;

    private String motif;

    private String userId;

    private LocalDateTime dateRetour;

    private Boolean actif;

    private String annuleParUserId;

    private String motifAnnulation;

    private LocalDateTime dateAnnulation;

    private String currencyCode;

    public InvoiceReturnJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getReturnId() { return returnId; }
    public void setReturnId(String returnId) { this.returnId = returnId; }
    public Integer getLineIndex() { return lineIndex; }
    public void setLineIndex(Integer lineIndex) { this.lineIndex = lineIndex; }
    public String getStockMovementId() { return stockMovementId; }
    public void setStockMovementId(String stockMovementId) { this.stockMovementId = stockMovementId; }
    public String getCancellationMovementId() { return cancellationMovementId; }
    public void setCancellationMovementId(String cancellationMovementId) { this.cancellationMovementId = cancellationMovementId; }
    public Boolean getStockMovementApplied() { return stockMovementApplied; }
    public void setStockMovementApplied(Boolean stockMovementApplied) { this.stockMovementApplied = stockMovementApplied; }

    public String getInvoiceId() { return invoice != null ? invoice.getId() : null; }
    public InvoiceJpa getInvoice() { return invoice; }
    public void setInvoice(InvoiceJpa invoice) { this.invoice = invoice; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }

    public String getNomProduit() { return nomProduit; }
    public void setNomProduit(String nomProduit) { this.nomProduit = nomProduit; }

    public String getUnite() { return unite; }
    public void setUnite(String unite) { this.unite = unite; }

    public Double getQuantite() { return quantite; }
    public void setQuantite(Double quantite) { this.quantite = quantite; }

    public String getLocalisation() { return localisation; }
    public void setLocalisation(String localisation) { this.localisation = localisation; }

    public Double getPrixUnitaire() { return prixUnitaire; }
    public void setPrixUnitaire(Double prixUnitaire) { this.prixUnitaire = prixUnitaire; }
    public String getPrixUnitaireExact() { return prixUnitaireExact; }
    public void setPrixUnitaireExact(String prixUnitaireExact) { this.prixUnitaireExact = prixUnitaireExact; }

    public Double getMontantHtRetour() { return montantHtRetour; }
    public void setMontantHtRetour(Double montantHtRetour) { this.montantHtRetour = montantHtRetour; }
    public String getMontantHtRetourExact() { return montantHtRetourExact; }
    public void setMontantHtRetourExact(String montantHtRetourExact) { this.montantHtRetourExact = montantHtRetourExact; }

    public Double getMontantTvaRetour() { return montantTvaRetour; }
    public void setMontantTvaRetour(Double montantTvaRetour) { this.montantTvaRetour = montantTvaRetour; }
    public String getMontantTvaRetourExact() { return montantTvaRetourExact; }
    public void setMontantTvaRetourExact(String montantTvaRetourExact) { this.montantTvaRetourExact = montantTvaRetourExact; }

    public Double getMontantTtcRetour() { return montantTtcRetour; }
    public void setMontantTtcRetour(Double montantTtcRetour) { this.montantTtcRetour = montantTtcRetour; }
    public String getMontantTtcRetourExact() { return montantTtcRetourExact; }
    public void setMontantTtcRetourExact(String montantTtcRetourExact) { this.montantTtcRetourExact = montantTtcRetourExact; }

    public Boolean getTvaApplicable() { return tvaApplicable; }
    public void setTvaApplicable(Boolean tvaApplicable) { this.tvaApplicable = tvaApplicable; }

    public Double getTauxTva() { return tauxTva; }
    public void setTauxTva(Double tauxTva) { this.tauxTva = tauxTva; }

    public Boolean getPrixTtcSaisi() { return prixTtcSaisi; }
    public void setPrixTtcSaisi(Boolean prixTtcSaisi) { this.prixTtcSaisi = prixTtcSaisi; }

    public String getAvoirNumero() { return avoirNumero; }
    public void setAvoirNumero(String avoirNumero) { this.avoirNumero = avoirNumero; }

    public Double getMontantAvoir() { return montantAvoir; }
    public void setMontantAvoir(Double montantAvoir) { this.montantAvoir = montantAvoir; }
    public String getMontantAvoirExact() { return montantAvoirExact; }
    public void setMontantAvoirExact(String montantAvoirExact) { this.montantAvoirExact = montantAvoirExact; }

    public String getMotif() { return motif; }
    public void setMotif(String motif) { this.motif = motif; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public LocalDateTime getDateRetour() { return dateRetour; }
    public void setDateRetour(LocalDateTime dateRetour) { this.dateRetour = dateRetour; }

    public Boolean getActif() { return actif; }
    public void setActif(Boolean actif) { this.actif = actif; }

    public String getAnnuleParUserId() { return annuleParUserId; }
    public void setAnnuleParUserId(String annuleParUserId) { this.annuleParUserId = annuleParUserId; }

    public String getMotifAnnulation() { return motifAnnulation; }
    public void setMotifAnnulation(String motifAnnulation) { this.motifAnnulation = motifAnnulation; }

    public LocalDateTime getDateAnnulation() { return dateAnnulation; }
    public void setDateAnnulation(LocalDateTime dateAnnulation) { this.dateAnnulation = dateAnnulation; }

    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }
}
