package ch.sghaier.mystocky.fiscal.tax;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;

/**
 * Résultat complet d'un calcul de taxes pour une pièce ou un ensemble de lignes (S20.2-A).
 *
 * @param lineTaxes Liste ordonnée des taxes appliquées par ligne
 * @param totalHT Montant total net hors taxe
 * @param totalTax Montant total de taxe
 * @param totalTTC Montant total toutes taxes comprises (totalHT + totalTax)
 * @param taxSummary Récapitulatif ventilé par code taxe
 */
public record TaxCalculationResult(
        List<AppliedTax> lineTaxes,
        BigDecimal totalHT,
        BigDecimal totalTax,
        BigDecimal totalTTC,
        List<TaxSummaryLine> taxSummary
) {
    public TaxCalculationResult {
        Objects.requireNonNull(lineTaxes, "lineTaxes cannot be null");
        Objects.requireNonNull(totalHT, "totalHT cannot be null");
        Objects.requireNonNull(totalTax, "totalTax cannot be null");
        Objects.requireNonNull(totalTTC, "totalTTC cannot be null");
        Objects.requireNonNull(taxSummary, "taxSummary cannot be null");
        lineTaxes = List.copyOf(lineTaxes);
        taxSummary = List.copyOf(taxSummary);
    }
}
