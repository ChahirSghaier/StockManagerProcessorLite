package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.time.LocalDateTime;

@Entity
@Table(name = "invoice_payments")
public class InvoicePaymentJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_invoice_payment_invoice"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private InvoiceJpa invoice;

    private String userId;

    private String modePaiement;

    private Double montant;

    @Column(name = "montant_exact", columnDefinition = "text")
    private String montantExact;

    private LocalDateTime datePaiement;

    private LocalDateTime dateEcheance;

    private String reference;

    private Double cumulPaye;

    @Column(name = "cumul_paye_exact", columnDefinition = "text")
    private String cumulPayeExact;

    private Double resteApresPaiement;

    @Column(name = "reste_apres_paiement_exact", columnDefinition = "text")
    private String resteApresPaiementExact;

    private Double resteApres;

    private Double montantRecu;

    @Column(name = "montant_recu_exact", columnDefinition = "text")
    private String montantRecuExact;

    private Double montantRendu;

    @Column(name = "montant_rendu_exact", columnDefinition = "text")
    private String montantRenduExact;

    private String idempotencyKey;

    private String currencyCode;

    public InvoicePaymentJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getInvoiceId() { return invoice != null ? invoice.getId() : null; }
    public InvoiceJpa getInvoice() { return invoice; }
    public void setInvoice(InvoiceJpa invoice) { this.invoice = invoice; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getModePaiement() { return modePaiement; }
    public void setModePaiement(String modePaiement) { this.modePaiement = modePaiement; }

    public Double getMontant() { return montant; }
    public void setMontant(Double montant) { this.montant = montant; }
    public String getMontantExact() { return montantExact; }
    public void setMontantExact(String montantExact) { this.montantExact = montantExact; }

    public LocalDateTime getDatePaiement() { return datePaiement; }
    public void setDatePaiement(LocalDateTime datePaiement) { this.datePaiement = datePaiement; }

    public LocalDateTime getDateEcheance() { return dateEcheance; }
    public void setDateEcheance(LocalDateTime dateEcheance) { this.dateEcheance = dateEcheance; }

    public String getReference() { return reference; }
    public void setReference(String reference) { this.reference = reference; }

    public Double getCumulPaye() { return cumulPaye; }
    public void setCumulPaye(Double cumulPaye) { this.cumulPaye = cumulPaye; }
    public String getCumulPayeExact() { return cumulPayeExact; }
    public void setCumulPayeExact(String cumulPayeExact) { this.cumulPayeExact = cumulPayeExact; }

    public Double getResteApresPaiement() { return resteApresPaiement; }
    public void setResteApresPaiement(Double resteApresPaiement) { this.resteApresPaiement = resteApresPaiement; }
    public String getResteApresPaiementExact() { return resteApresPaiementExact; }
    public void setResteApresPaiementExact(String resteApresPaiementExact) { this.resteApresPaiementExact = resteApresPaiementExact; }

    public Double getResteApres() { return resteApres; }
    public void setResteApres(Double resteApres) { this.resteApres = resteApres; }

    public Double getMontantRecu() { return montantRecu; }
    public void setMontantRecu(Double montantRecu) { this.montantRecu = montantRecu; }
    public String getMontantRecuExact() { return montantRecuExact; }
    public void setMontantRecuExact(String montantRecuExact) { this.montantRecuExact = montantRecuExact; }

    public Double getMontantRendu() { return montantRendu; }
    public void setMontantRendu(Double montantRendu) { this.montantRendu = montantRendu; }
    public String getMontantRenduExact() { return montantRenduExact; }
    public void setMontantRenduExact(String montantRenduExact) { this.montantRenduExact = montantRenduExact; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }
}
