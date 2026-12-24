package ch.sghaier.mystocky.entities.facture;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Data
@EqualsAndHashCode(exclude = "id")
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Getter
@Setter
public class LigneFacture {
    private String produitId;
    private String serviceId;
    private String nomProduit;
    private Double quantite;
    private String unite;
    /** Quantite convertie dans l'unite de stock (base). */
    private Double quantiteBase;
    /** Unite de stock (base). */
    private String uniteBase;
    /** Libelle d'equivalence: ex "6 Carton = 144 Piece". */
    private String conversionLabel;
    private String localisation;
    private BigDecimal prixUnitaire;
    private BigDecimal sousTotal;
    private String sourcePurchaseInvoiceId;
    @Builder.Default
    private Boolean tvaApplicable = Boolean.TRUE;
    private BigDecimal tauxTva;
    private Boolean prixTtcSaisi;

    // --- S20.2-B1 : Multi-tax snapshot fields ---

    /** Code officiel de la taxe appliquée (ex: "TVA_19", "TVA_13", "EXO_0"). */
    private String taxCode;

    /** Libellé légal de la taxe (ex: "TVA Normale 19%"). */
    private String taxName;

    /** Taux décimal snapshot de la taxe (ex: 0.190). Remplace tauxTva pour le nouveau calcul. */
    private BigDecimal taxRate;

    private TaxTreatment taxTreatment;

    /** Indique si le prix unitaire saisi inclut la taxe (TTC). */
    private Boolean taxIncludedInPrice;

    /** Snapshot fiscal immuable de la taxe appliquée à cette ligne. */
    private AppliedTaxLine appliedTaxLine;
    private NouveauProduitFacture nouveauProduit;
    @Builder.Default
    private Boolean horsStock = Boolean.FALSE;
    private BigDecimal prixUnitHT;
    private BigDecimal grossHT;
    private BigDecimal netHT;
    private BigDecimal vatAmount;
    private BigDecimal totalTTC;
    private BigDecimal coutUnitaireHT;
    private BigDecimal coutTotalHT;
    private BigDecimal profitHT;
    private Double margePct;

    /** Persistent invoice-line identity. Null means the line has not been persisted yet. */
    @JsonIgnore
    private Long id;

    /** Internal exact v2 snapshot; HTTP payloads continue to use their existing DTO contract. */
    @JsonIgnore
    private ExactInvoiceCostSnapshot exactCostSnapshot;

    /** Keeps the pre-identity all-arguments constructor source-compatible. */
    public LigneFacture(
            String produitId,
            String serviceId,
            String nomProduit,
            Double quantite,
            String unite,
            Double quantiteBase,
            String uniteBase,
            String conversionLabel,
            String localisation,
            BigDecimal prixUnitaire,
            BigDecimal sousTotal,
            String sourcePurchaseInvoiceId,
            Boolean tvaApplicable,
            BigDecimal tauxTva,
            Boolean prixTtcSaisi,
            String taxCode,
            String taxName,
            BigDecimal taxRate,
            TaxTreatment taxTreatment,
            Boolean taxIncludedInPrice,
            AppliedTaxLine appliedTaxLine,
            NouveauProduitFacture nouveauProduit,
            Boolean horsStock,
            BigDecimal prixUnitHT,
            BigDecimal grossHT,
            BigDecimal netHT,
            BigDecimal vatAmount,
            BigDecimal totalTTC,
            BigDecimal coutUnitaireHT,
            BigDecimal coutTotalHT,
            BigDecimal profitHT,
            Double margePct
    ) {
        this(produitId, serviceId, nomProduit, quantite, unite, quantiteBase, uniteBase,
                conversionLabel, localisation, prixUnitaire, sousTotal, sourcePurchaseInvoiceId,
                tvaApplicable, tauxTva, prixTtcSaisi, taxCode, taxName, taxRate, taxTreatment,
                taxIncludedInPrice, appliedTaxLine, nouveauProduit, horsStock, prixUnitHT, grossHT,
                netHT, vatAmount, totalTTC, coutUnitaireHT, coutTotalHT, profitHT, margePct, null, null);
    }

    /** Keeps the pre-snapshot all-arguments constructor, including persistent identity, source-compatible. */
    public LigneFacture(
            String produitId,
            String serviceId,
            String nomProduit,
            Double quantite,
            String unite,
            Double quantiteBase,
            String uniteBase,
            String conversionLabel,
            String localisation,
            BigDecimal prixUnitaire,
            BigDecimal sousTotal,
            String sourcePurchaseInvoiceId,
            Boolean tvaApplicable,
            BigDecimal tauxTva,
            Boolean prixTtcSaisi,
            String taxCode,
            String taxName,
            BigDecimal taxRate,
            TaxTreatment taxTreatment,
            Boolean taxIncludedInPrice,
            AppliedTaxLine appliedTaxLine,
            NouveauProduitFacture nouveauProduit,
            Boolean horsStock,
            BigDecimal prixUnitHT,
            BigDecimal grossHT,
            BigDecimal netHT,
            BigDecimal vatAmount,
            BigDecimal totalTTC,
            BigDecimal coutUnitaireHT,
            BigDecimal coutTotalHT,
            BigDecimal profitHT,
            Double margePct,
            Long id
    ) {
        this(produitId, serviceId, nomProduit, quantite, unite, quantiteBase, uniteBase,
                conversionLabel, localisation, prixUnitaire, sousTotal, sourcePurchaseInvoiceId,
                tvaApplicable, tauxTva, prixTtcSaisi, taxCode, taxName, taxRate, taxTreatment,
                taxIncludedInPrice, appliedTaxLine, nouveauProduit, horsStock, prixUnitHT, grossHT,
                netHT, vatAmount, totalTTC, coutUnitaireHT, coutTotalHT, profitHT, margePct, id, null);
    }
}
