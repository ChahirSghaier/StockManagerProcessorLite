package ch.sghaier.mystocky.entities.facture;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;

/**
 * Résultat complet du calcul fiscal d'une facture (S20.2-B1).
 * <p>
 * Ce snapshot encapsule :
 * <ul>
 *   <li>Les taxes appliquées par ligne ({@code lineTaxes})</li>
 *   <li>Le récapitulatif agrégé par code de taxe ({@code taxSummary})</li>
 *   <li>Les totaux financiers de la facture (HT, Tax, TTC)</li>
 * </ul>
 * <p>
 * Ce résultat est produit par {@code TaxApplicationService} et consommé par
 * {@code FactureTotalsService} pour peupler la facture et ses lignes.
 *
 * @param lineTaxes   Taxes appliquées par ligne (une entrée par ligne de facture)
 * @param taxSummary  Récapitulatif agrégé par code de taxe (trié par taux décroissant)
 * @param totalHT     Montant total net hors taxe
 * @param totalTax    Montant total de taxe
 * @param totalTTC    Montant total toutes taxes comprises (totalHT + totalTax)
 */
public record TaxCalculationSnapshot(
        List<AppliedTaxLine> lineTaxes,
        List<InvoiceTaxSummary> taxSummary,
        BigDecimal totalHT,
        BigDecimal totalTax,
        BigDecimal totalTTC
) {
    public TaxCalculationSnapshot {
        Objects.requireNonNull(lineTaxes, "lineTaxes cannot be null");
        Objects.requireNonNull(taxSummary, "taxSummary cannot be null");
        Objects.requireNonNull(totalHT, "totalHT cannot be null");
        Objects.requireNonNull(totalTax, "totalTax cannot be null");
        Objects.requireNonNull(totalTTC, "totalTTC cannot be null");
        lineTaxes = List.copyOf(lineTaxes);
        taxSummary = List.copyOf(taxSummary);
    }

    /**
     * Crée un snapshot vide (aucune ligne, totaux à zéro).
     */
    public static TaxCalculationSnapshot empty(int scale) {
        BigDecimal zero = BigDecimal.ZERO.setScale(scale);
        return new TaxCalculationSnapshot(List.of(), List.of(), zero, zero, zero);
    }

    /**
     * Vérifie la cohérence arithmétique : totalHT + totalTax == totalTTC.
     */
    public boolean isArithmeticallyConsistent() {
        return totalHT.add(totalTax).compareTo(totalTTC) == 0;
    }
}
