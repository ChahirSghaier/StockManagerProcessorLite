package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "invoices", indexes = {
    @Index(name = "idx_invoices_type", columnList = "type"),
    @Index(name = "idx_invoices_statut", columnList = "statut"),
    @Index(name = "idx_invoices_vendeurId", columnList = "vendeurId"),
    @Index(name = "idx_invoices_acheteurId", columnList = "acheteurId"),
    @Index(name = "idx_invoices_agentId", columnList = "agentId"),
    @Index(name = "idx_invoices_numeroFacture", columnList = "numeroFacture"),
    @Index(name = "idx_invoices_dateEmission", columnList = "dateEmission"),
    @Index(name = "idx_invoices_customerLongId", columnList = "customerLongId")
})
public class InvoiceJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String type;

    @Column(nullable = false)
    private String nature;

    private String numeroFacture;

    private String fournisseurId;

    private String fournisseur;

    private String vendeurId;

    private String acheteurId;

    private Long customerLongId;

    private LocalDateTime dateEmission;

    private String agentId;

    private String sessionId;

    private Double montantHt;

    private Double tva;

    private Double montantTtc;

    @Column(name = "montant_ht_exact", columnDefinition = "TEXT")
    private String montantHtExact;

    @Column(name = "tva_exact", columnDefinition = "TEXT")
    private String tvaExact;

    @Column(name = "montant_ttc_exact", columnDefinition = "TEXT")
    private String montantTtcExact;

    @Column(name = "remise_globale")
    private Double remiseGlobale = 0d;

    @Column(name = "remise_globale_exact", columnDefinition = "TEXT")
    private String remiseGlobaleExact;

    @Column(name = "stock_exit_processed", nullable = false)
    private boolean stockExitProcessed;

    private Boolean tvaApplicable;

    private Double tauxTva;

    private String statut;

    private String paidByUserId;

    private String modePaiement;

    private Double montantPaye;

    @Column(name = "montant_paye_exact", columnDefinition = "TEXT")
    private String montantPayeExact;

    private LocalDateTime datePaiement;

    @Column(columnDefinition = "TEXT")
    private String eInvoiceSignature;

    private byte[] documentScanne;

    private String documentNom;

    private String documentType;

    private String annuleeParUserId;

    private LocalDateTime dateAnnulation;

    private String motifAnnulation;

    private LocalDateTime dateCreation;

    private LocalDateTime dateModification;

    private String currencyCode;

    @Column(unique = true)
    private String idempotencyKey;

    @Column(name = "tax_summary_json", columnDefinition = "TEXT")
    private String taxSummaryJson;

    public InvoiceJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getNature() { return nature; }
    public void setNature(String nature) { this.nature = nature; }

    public String getNumeroFacture() { return numeroFacture; }
    public void setNumeroFacture(String numeroFacture) { this.numeroFacture = numeroFacture; }

    public String getFournisseurId() { return fournisseurId; }
    public void setFournisseurId(String fournisseurId) { this.fournisseurId = fournisseurId; }

    public String getFournisseur() { return fournisseur; }
    public void setFournisseur(String fournisseur) { this.fournisseur = fournisseur; }

    public String getVendeurId() { return vendeurId; }
    public void setVendeurId(String vendeurId) { this.vendeurId = vendeurId; }

    public String getAcheteurId() { return acheteurId; }
    public void setAcheteurId(String acheteurId) { this.acheteurId = acheteurId; }

    public Long getCustomerLongId() { return customerLongId; }
    public void setCustomerLongId(Long customerLongId) { this.customerLongId = customerLongId; }

    public LocalDateTime getDateEmission() { return dateEmission; }
    public void setDateEmission(LocalDateTime dateEmission) { this.dateEmission = dateEmission; }

    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public Double getMontantHt() { return montantHt; }
    public void setMontantHt(Double montantHt) { this.montantHt = montantHt; }

    public Double getTva() { return tva; }
    public void setTva(Double tva) { this.tva = tva; }

    public Double getMontantTtc() { return montantTtc; }
    public void setMontantTtc(Double montantTtc) { this.montantTtc = montantTtc; }

    public String getMontantHtExact() { return montantHtExact; }
    public void setMontantHtExact(String montantHtExact) { this.montantHtExact = montantHtExact; }

    public String getTvaExact() { return tvaExact; }
    public void setTvaExact(String tvaExact) { this.tvaExact = tvaExact; }

    public String getMontantTtcExact() { return montantTtcExact; }
    public void setMontantTtcExact(String montantTtcExact) { this.montantTtcExact = montantTtcExact; }

    public Double getRemiseGlobale() { return remiseGlobale; }
    public void setRemiseGlobale(Double remiseGlobale) { this.remiseGlobale = remiseGlobale; }

    public String getRemiseGlobaleExact() { return remiseGlobaleExact; }
    public void setRemiseGlobaleExact(String remiseGlobaleExact) { this.remiseGlobaleExact = remiseGlobaleExact; }

    public boolean isStockExitProcessed() { return stockExitProcessed; }
    public void setStockExitProcessed(boolean stockExitProcessed) { this.stockExitProcessed = stockExitProcessed; }

    public Boolean getTvaApplicable() { return tvaApplicable; }
    public void setTvaApplicable(Boolean tvaApplicable) { this.tvaApplicable = tvaApplicable; }

    public Double getTauxTva() { return tauxTva; }
    public void setTauxTva(Double tauxTva) { this.tauxTva = tauxTva; }

    public String getStatut() { return statut; }
    public void setStatut(String statut) { this.statut = statut; }

    public String getPaidByUserId() { return paidByUserId; }
    public void setPaidByUserId(String paidByUserId) { this.paidByUserId = paidByUserId; }

    public String getModePaiement() { return modePaiement; }
    public void setModePaiement(String modePaiement) { this.modePaiement = modePaiement; }

    public Double getMontantPaye() { return montantPaye; }
    public void setMontantPaye(Double montantPaye) { this.montantPaye = montantPaye; }

    public String getMontantPayeExact() { return montantPayeExact; }
    public void setMontantPayeExact(String montantPayeExact) { this.montantPayeExact = montantPayeExact; }

    public LocalDateTime getDatePaiement() { return datePaiement; }
    public void setDatePaiement(LocalDateTime datePaiement) { this.datePaiement = datePaiement; }

    public String getEInvoiceSignature() { return eInvoiceSignature; }
    public void setEInvoiceSignature(String eInvoiceSignature) { this.eInvoiceSignature = eInvoiceSignature; }

    public byte[] getDocumentScanne() { return documentScanne; }
    public void setDocumentScanne(byte[] documentScanne) { this.documentScanne = documentScanne; }

    public String getDocumentNom() { return documentNom; }
    public void setDocumentNom(String documentNom) { this.documentNom = documentNom; }

    public String getDocumentType() { return documentType; }
    public void setDocumentType(String documentType) { this.documentType = documentType; }

    public String getAnnuleeParUserId() { return annuleeParUserId; }
    public void setAnnuleeParUserId(String annuleeParUserId) { this.annuleeParUserId = annuleeParUserId; }

    public LocalDateTime getDateAnnulation() { return dateAnnulation; }
    public void setDateAnnulation(LocalDateTime dateAnnulation) { this.dateAnnulation = dateAnnulation; }

    public String getMotifAnnulation() { return motifAnnulation; }
    public void setMotifAnnulation(String motifAnnulation) { this.motifAnnulation = motifAnnulation; }

    public LocalDateTime getDateCreation() { return dateCreation; }
    public void setDateCreation(LocalDateTime dateCreation) { this.dateCreation = dateCreation; }

    public LocalDateTime getDateModification() { return dateModification; }
    public void setDateModification(LocalDateTime dateModification) { this.dateModification = dateModification; }

    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getTaxSummaryJson() { return taxSummaryJson; }
    public void setTaxSummaryJson(String taxSummaryJson) { this.taxSummaryJson = taxSummaryJson; }
}
