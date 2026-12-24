package ch.sghaier.mystocky.fiscal.tax;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Représente une taxe unitaire appliquée à une ligne de pièce commerciale (S20.2-A).
 *
 * @param taxCode Code officiel de la taxe (ex: "TVA_19", "TVA_13", "TVA_7", "EXO_0")
 * @param name Nom lisible de la taxe (ex: "TVA Normale 19%")
 * @param rate Taux décimal effectif (ex: 0.190 pour 19%)
 * @param taxableBase Montant de la base HT soumise à la taxe
 * @param taxAmount Montant de la taxe calculée
 * @param includedInPrice Indique si le prix d'origine incluait la taxe (TTC saisi)
 */
public record AppliedTax(
        String taxCode,
        String name,
        BigDecimal rate,
        BigDecimal taxableBase,
        BigDecimal taxAmount,
        boolean includedInPrice
) {
    public AppliedTax {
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
