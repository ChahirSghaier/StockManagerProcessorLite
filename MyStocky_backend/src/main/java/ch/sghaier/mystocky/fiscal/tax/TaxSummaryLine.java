package ch.sghaier.mystocky.fiscal.tax;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Ligne de récapitulatif fiscal d'une pièce commerciale, regroupée par taxe (S20.2-A).
 *
 * @param taxCode Code officiel de la taxe (ex: "TVA_19")
 * @param name Libellé de la taxe (ex: "TVA Normale 19%")
 * @param rate Taux décimal (ex: 0.190)
 * @param taxableBase Somme cumulée des bases HT pour cette taxe
 * @param taxAmount Somme cumulée du montant de taxe pour cette taxe
 */
public record TaxSummaryLine(
        String taxCode,
        String name,
        BigDecimal rate,
        BigDecimal taxableBase,
        BigDecimal taxAmount
) {
    public TaxSummaryLine {
        Objects.requireNonNull(taxCode, "taxCode cannot be null");
        if (taxCode.isBlank()) {
            throw new IllegalArgumentException("taxCode cannot be blank");
        }
        Objects.requireNonNull(name, "name cannot be null");
        Objects.requireNonNull(rate, "rate cannot be null");
        Objects.requireNonNull(taxableBase, "taxableBase cannot be null");
        Objects.requireNonNull(taxAmount, "taxAmount cannot be null");

        if (rate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax rate cannot be negative: " + rate);
        }
        if (taxableBase.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Taxable base cannot be negative: " + taxableBase);
        }
        if (taxAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax amount cannot be negative: " + taxAmount);
        }
    }

    public BigDecimal totalTTC() {
        return taxableBase.add(taxAmount);
    }
}
