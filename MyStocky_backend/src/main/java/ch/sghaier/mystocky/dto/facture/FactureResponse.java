package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FactureResponse {
    private String id;
    private TypeFacture type;
    private FactureNature nature;
    private boolean stockImpacting;
    private boolean horsStock;
    private String numeroFacture;
    private String fournisseurId;
    private String fournisseur;
    private FacturePartyResponse vendeur;
    private FacturePartyResponse acheteur;
    private LocalDate dateEmission;
    private String agentId;
    private String sessionId;
    private List<LigneFactureResponse> lignes;
    private BigDecimal montantHT;
    private BigDecimal tva;
    private BigDecimal montantTTC;
    private BigDecimal remiseGlobale;
    private BigDecimal netAEncaisser;
    private Boolean tvaApplicable;
    private BigDecimal tauxTva;
    private List<ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary> taxSummary;
    private BigDecimal totalCostHT;
    private BigDecimal profitHT;
    private Double margePct;
    private Boolean finalTotalsManagedByBackend;
    private FactureStatus statut;
    private String paidByUserId;
    private ModePaiement modePaiement;
    private BigDecimal montantPaye;
    private BigDecimal resteAPayer;
    private LocalDateTime datePaiement;
    private List<PaiementFactureResponse> historiquePaiements;
    private List<ch.sghaier.mystocky.entities.facture.RemboursementFacture> historiqueRemboursements;
    private BigDecimal totalPaid;
    private BigDecimal totalRefunded;
    private BigDecimal remainingToRefund;
    private List<RetourFactureResponse> historiqueRetours;
    private String annuleeParUserId;
    private LocalDateTime dateAnnulation;
    private String motifAnnulation;
    private String documentNom;
    private String typeDocument;
    private boolean hasDocument;
    private EInvoiceSignatureData eInvoiceSignatureData;
    private LocalDateTime dateCreation;
    private LocalDateTime dateModification;
}
