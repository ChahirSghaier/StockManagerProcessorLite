package ch.sghaier.mystocky.entities.facture;

import com.fasterxml.jackson.annotation.JsonIgnore;
import ch.sghaier.mystocky.dto.facture.CreateFactureAgentRequest;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.services.facture.FactureNatureRules;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import ch.sghaier.mystocky.utilities.MoneyUtils;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Facture {
    private static final int MONEY_SCALE = 3;

    private String id;

    @Builder.Default
    private TypeFacture type = TypeFacture.VENTE;

    @Builder.Default
    private FactureNature nature = FactureNature.AUTRE;

    private String numeroFacture;
    private String fournisseurId;
    private String fournisseur;
    private FactureParty vendeur;
    private FactureParty acheteur;
    private LocalDate dateEmission;
    private String agentId;
    private String sessionId;
    private String currencyCode;

    @Builder.Default
    private List<LigneFacture> lignes = new ArrayList<>();

    @Builder.Default
    private BigDecimal montantHT = BigDecimal.ZERO;
    @Builder.Default
    private BigDecimal tva = BigDecimal.ZERO;
    @Builder.Default
    private BigDecimal montantTTC = BigDecimal.ZERO;
    @Builder.Default
    private BigDecimal remiseGlobale = BigDecimal.ZERO;
    @JsonIgnore
    private BigDecimal montantNetCorrige;
    private boolean stockExitProcessed;
    @Builder.Default
    private Boolean tvaApplicable = Boolean.TRUE;
    private BigDecimal tauxTva;

    @JsonIgnore
    private boolean legacyFinancialSnapshot;

    @JsonIgnore
    private boolean legacyPaidSnapshot;

    @JsonIgnore
    private String legacyTaxSummaryJson;

    // --- S20.2-B1 : Multi-tax snapshot ---

    /** Récapitulatif fiscal agrégé par code de taxe (S20.2-B1). */
    @Builder.Default
    private List<InvoiceTaxSummary> taxSummary = new ArrayList<>();

    /** Snapshot complet du calcul fiscal de la facture (S20.2-B1). */
    private TaxCalculationSnapshot taxCalculationSnapshot;

    private BigDecimal totalCostHT;
    private BigDecimal profitHT;
    private Double margePct;

    @Builder.Default
    private FactureStatus statut = FactureStatus.EN_ATTENTE;

    private String paidByUserId;
    private ModePaiement modePaiement;

    @Builder.Default
    private BigDecimal montantPaye = BigDecimal.ZERO;

    private LocalDateTime datePaiement;

    @Builder.Default
    private List<PaiementFacture> historiquePaiements = new ArrayList<>();

    @Builder.Default
    private List<RemboursementFacture> historiqueRemboursements = new ArrayList<>();

    @Builder.Default
    private List<RetourFacture> historiqueRetours = new ArrayList<>();

    private String annuleeParUserId;
    private LocalDateTime dateAnnulation;
    private String motifAnnulation;

    private byte[] documentScanne;
    private String documentNom;
    private String typeDocument;
    private EInvoiceSignatureData eInvoiceSignatureData;

    @Builder.Default
    private LocalDateTime dateCreation = LocalDateTime.now();

    private LocalDateTime dateModification;

    public void recalculerMontants(BigDecimal tauxTVA) {
        BigDecimal ht = (lignes == null ? List.<LigneFacture>of() : lignes)
                .stream()
                .map(line -> line != null && line.getSousTotal() != null ? line.getSousTotal() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal safeTvaRate = tauxTVA == null ? BigDecimal.ZERO : tauxTVA;

        this.montantHT = ht;
        this.tva = MoneyUtils.tax(ht.multiply(safeTvaRate));
        this.montantTTC = MoneyUtils.money(ht.add(this.tva));
        this.dateModification = LocalDateTime.now();
    }

    public void marquerCommeValidee(String userId) {
        this.statut = FactureStatus.VALIDEE;
        this.dateModification = LocalDateTime.now();
    }

    public void marquerCommePayee(String userId, ModePaiement mode, BigDecimal montant) {
        enregistrerPaiement(userId, mode, montant);
    }

    public void enregistrerPaiement(String userId, ModePaiement mode, BigDecimal montant) {
        enregistrerPaiement(userId, mode, montant, null, null);
    }

    public void enregistrerPaiement(
            String userId,
            ModePaiement mode,
            BigDecimal montant,
            String reference,
            LocalDate dateEcheance
    ) {
        if (!FactureStatus.VALIDEE.equals(this.statut)
                && !FactureStatus.PARTIELLEMENT_PAYEE.equals(this.statut)) {
            throw new IllegalStateException("Facture doit etre validee avant paiement");
        }
        BigDecimal paymentAmount = normalizeMoney(montant);
        if (paymentAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Montant de paiement invalide");
        }

        BigDecimal total = normalizeMoney(netAEncaisser());
        BigDecimal dejaPaye = normalizeMoney(montantPayeOrZero());
        BigDecimal resteAvantPaiement = normalizeMoney(total.subtract(dejaPaye));

        if (resteAvantPaiement.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("Facture deja soldee");
        }

        if (paymentAmount.compareTo(resteAvantPaiement) > 0) {
            throw new IllegalArgumentException("Montant de paiement superieur au reste a payer");
        }

        LocalDateTime paymentDate = LocalDateTime.now();
        BigDecimal nouveauCumul = normalizeMoney(dejaPaye.add(paymentAmount));
        BigDecimal resteApresPaiement = normalizeMoney(total.subtract(nouveauCumul).max(BigDecimal.ZERO));
        boolean cumulativeUsesLegacyPaid = this.legacyPaidSnapshot;
        boolean remainingUsesLegacyFinancials = this.legacyFinancialSnapshot || cumulativeUsesLegacyPaid;

        if (this.historiquePaiements == null) {
            this.historiquePaiements = new ArrayList<>();
        }

        this.historiquePaiements.add(PaiementFacture.builder()
                .userId(userId)
                .modePaiement(mode)
                .montant(paymentAmount)
                .datePaiement(paymentDate)
                .dateEcheance(dateEcheance)
                .reference(normalizeReference(reference))
                .cumulPaye(nouveauCumul)
                .resteApresPaiement(resteApresPaiement)
                .legacyCumulativeSnapshot(cumulativeUsesLegacyPaid)
                .legacyRemainingSnapshot(remainingUsesLegacyFinancials)
                .build());

        this.paidByUserId = userId;
        this.modePaiement = mode;
        this.montantPaye = nouveauCumul;
        this.datePaiement = paymentDate;
        this.statut = resteApresPaiement.compareTo(BigDecimal.ZERO) == 0
                ? FactureStatus.PAYEE
                : FactureStatus.PARTIELLEMENT_PAYEE;
        this.dateModification = paymentDate;
    }

    private BigDecimal normalizeMoney(BigDecimal amount) {
        return (amount == null ? BigDecimal.ZERO : amount).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public void enregistrerRetour(String userId, LigneFacture ligneReference, Double quantiteRetour, String motif) {
        BigDecimal qty = quantiteRetour == null ? BigDecimal.ZERO : BigDecimal.valueOf(quantiteRetour);
        if (qty.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Quantite retour invalide");
        }

        if (this.historiqueRetours == null) {
            this.historiqueRetours = new ArrayList<>();
        }

        this.historiqueRetours.add(RetourFacture.builder()
                .produitId(ligneReference != null ? ligneReference.getProduitId() : null)
                .nomProduit(ligneReference != null ? ligneReference.getNomProduit() : null)
                .unite(ligneReference != null ? ligneReference.getUnite() : null)
                .quantite(qty.doubleValue())
                .motif(normalizeOptionalText(motif))
                .userId(userId)
                .dateRetour(LocalDateTime.now())
                .build());

        this.dateModification = LocalDateTime.now();
    }

    public void annuler(String userId, String motif) {
        LocalDateTime now = LocalDateTime.now();
        this.statut = FactureStatus.ANNULEE;
        this.annuleeParUserId = userId;
        this.dateAnnulation = now;
        this.motifAnnulation = normalizeOptionalText(motif);
        this.dateModification = now;
    }

    public BigDecimal totalPaid() {
        if (historiquePaiements == null || historiquePaiements.isEmpty()) {
            return montantPayeOrZero(); // fallback to montantPaye if no history
        }
        return historiquePaiements.stream()
                .map(p -> p != null && p.getMontant() != null ? p.getMontant() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal totalRefunded() {
        if (historiqueRemboursements == null || historiqueRemboursements.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return historiqueRemboursements.stream()
                .map(r -> r != null && r.getMontant() != null ? r.getMontant() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal remainingToRefund() {
        return totalPaid().subtract(totalRefunded()).max(BigDecimal.ZERO);
    }

    public BigDecimal getResteAPayer() {
        return netAEncaisser().subtract(montantPayeOrZero()).max(BigDecimal.ZERO);
    }

    public BigDecimal netAEncaisser() {
        if (montantNetCorrige != null) {
            return montantNetCorrige;
        }
        return montantTtcOrZero().subtract(remiseGlobaleOrZero()).max(BigDecimal.ZERO);
    }

    public void appliquerMontantNetCorrige(BigDecimal montantNetCorrige) {
        if (montantNetCorrige == null || montantNetCorrige.signum() <= 0) {
            throw new IllegalArgumentException("Le montant net corrige doit etre positif");
        }
        if (montantPayeOrZero().compareTo(montantNetCorrige) > 0) {
            throw new IllegalArgumentException("Les paiements depassent le montant net corrige");
        }
        this.montantNetCorrige = montantNetCorrige;
        if (!FactureStatus.EN_ATTENTE.equals(statut) && !FactureStatus.ANNULEE.equals(statut)) {
            this.statut = montantPayeOrZero().compareTo(montantNetCorrige) == 0
                    ? FactureStatus.PAYEE
                    : montantPayeOrZero().signum() > 0
                            ? FactureStatus.PARTIELLEMENT_PAYEE
                            : FactureStatus.VALIDEE;
        }
    }

    public boolean hasPaiements() {
        if (historiquePaiements != null && !historiquePaiements.isEmpty()) {
            return true;
        }
        return montantPayeOrZero().compareTo(BigDecimal.ZERO) > 0;
    }

    public boolean estPayee() {
        BigDecimal total = netAEncaisser();
        if (total.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        return montantPayeOrZero().compareTo(total) >= 0;
    }

    public void ajouterLigne(LigneFacture ligne) {
        if (ligne == null) {
            return;
        }

        if (ligne.getSousTotal() == null && ligne.getPrixUnitaire() != null && ligne.getQuantite() != null) {
            ligne.setSousTotal(MoneyUtils.mul(ligne.getPrixUnitaire(), ligne.getQuantite()));
        }

        if (this.lignes == null) {
            this.lignes = new ArrayList<>();
        }

        this.lignes.add(ligne);
        this.dateModification = LocalDateTime.now();
    }

    public void supprimerLigne(int index) {
        if (this.lignes != null && index >= 0 && index < lignes.size()) {
            this.lignes.remove(index);
            this.dateModification = LocalDateTime.now();
        }
    }

    public static Facture fromRequest(CreateFactureRequest request, String userId) {
        Facture f = new Facture();
        f.numeroFacture = request.getNumeroFacture();
        // fournisseur removed in Phase D - sales-only
        f.dateEmission = request.getDateEmission();
        f.agentId = userId;
        f.lignes = request.getLignes() != null
                ? request.getLignes().stream()
                .map(l -> LigneFacture.builder()
                        .produitId(l.getProduitId())
                        .nomProduit(l.getNomProduit())
                        .quantite(l.getQuantite())
                        .unite(l.getUnite())
                        .localisation(l.getLocalisation())
                        .prixUnitaire(l.getPrixUnitaire())
                        .sousTotal(l.getSousTotal())
                        // sourcePurchaseInvoiceId removed in Phase D - sales-only
                        .nouveauProduit(NouveauProduitFacture.fromRequest(l.getNouveauProduit()))
                        .build())
                .toList()
                : new ArrayList<>();
        f.montantHT = BigDecimal.ZERO;
        f.tva = BigDecimal.ZERO;
        f.montantTTC = BigDecimal.ZERO;
        f.statut = FactureStatus.EN_ATTENTE;
        f.montantPaye = BigDecimal.ZERO;
        f.historiquePaiements = new ArrayList<>();
        f.historiqueRetours = new ArrayList<>();
        f.dateCreation = LocalDateTime.now();
        f.type = request.getTypeFacture();
        f.nature = FactureNatureRules.resolve(f.type, f.lignes);
        return f;
    }

    public static Facture fromAgentRequest(CreateFactureAgentRequest request, String userId) {
        Facture f = new Facture();
        f.numeroFacture = request.getNumeroFacture();
        // fournisseur removed in Phase D - sales-only
        f.dateEmission = request.getDateEmission();
        f.agentId = userId;
        f.lignes = request.getLignes() != null
                ? request.getLignes().stream()
                .map(l -> LigneFacture.builder()
                        .produitId(l.getProduitId())
                        .nomProduit(l.getNomProduit())
                        .quantite(l.getQuantite())
                        .unite(l.getUnite())
                        .localisation(l.getLocalisation())
                        .prixUnitaire(l.getPrixUnitaire())
                        .sousTotal(l.getSousTotal())
                        // sourcePurchaseInvoiceId removed in Phase D - sales-only
                        .nouveauProduit(NouveauProduitFacture.fromRequest(l.getNouveauProduit()))
                        .build())
                .toList()
                : new ArrayList<>();
        f.montantHT = BigDecimal.ZERO;
        f.tva = BigDecimal.ZERO;
        f.montantTTC = BigDecimal.ZERO;
        f.statut = FactureStatus.EN_ATTENTE;
        f.montantPaye = BigDecimal.ZERO;
        f.historiquePaiements = new ArrayList<>();
        f.historiqueRetours = new ArrayList<>();
        f.dateCreation = LocalDateTime.now();
        f.type = TypeFacture.VENTE;
        f.nature = FactureNatureRules.resolve(f.type, f.lignes);
        return f;
    }

    private BigDecimal montantPayeOrZero() {
        if (this.montantPaye != null) {
            return this.montantPaye;
        }

        if (this.historiquePaiements == null || this.historiquePaiements.isEmpty()) {
            return BigDecimal.ZERO;
        }

        return this.historiquePaiements.stream()
                .map(item -> item != null && item.getMontant() != null ? item.getMontant() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private BigDecimal montantTtcOrZero() {
        return this.montantTTC == null ? BigDecimal.ZERO : this.montantTTC;
    }

    private BigDecimal remiseGlobaleOrZero() {
        return this.remiseGlobale == null ? BigDecimal.ZERO : this.remiseGlobale;
    }

    private String normalizeReference(String reference) {
        if (reference == null) {
            return null;
        }
        String normalized = reference.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private String normalizeOptionalText(String text) {
        if (text == null) {
            return null;
        }
        String normalized = text.trim();
        return normalized.isEmpty() ? null : normalized;
    }
}






