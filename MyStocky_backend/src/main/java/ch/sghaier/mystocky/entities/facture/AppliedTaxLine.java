package ch.sghaier.mystocky.entities.facture;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Taxe appliquée à une ligne de facture — snapshot fiscal immuable (S20.2-B1).
 * <p>
 * Au moment de la création de la facture, chaque ligne génère un {@code AppliedTaxLine}
 * qui capture l'état complet de la taxe applicable. Après validation de la facture,
 * ce snapshot est immuable et ne dépend plus du {@code TaxDefinition} source.
 *
 * @param taxCode          Code officiel (ex: "TVA_19", "TVA_13", "EXO_0")
 * @param taxName          Libellé légal (ex: "TVA Normale 19%")
 * @param taxRate          Taux décimal snapshot (ex: 0.190)
 * @param taxableBase      Base HT soumise à la taxe
 * @param taxAmount        Montant de la taxe calculée
 * @param includedInPrice  {@code true} si le prix d'origine était TTC
 */
public record AppliedTaxLine(
        String taxCode,
        String taxName,
        BigDecimal taxRate,
        BigDecimal taxableBase,
        BigDecimal taxAmount,
        boolean includedInPrice
) {
    public AppliedTaxLine {
        Objects.requireNonNull(taxCode, "taxCode cannot be null");
        if (taxCode.isBlank()) {
            throw new IllegalArgumentException("taxCode cannot be blank");
        }
        Objects.requireNonNull(taxName, "taxName cannot be null");
        Objects.requireNonNull(taxRate, "taxRate cannot be null");
        Objects.requireNonNull(taxableBase, "taxableBase cannot be null");
        Objects.requireNonNull(taxAmount, "taxAmount cannot be null");

        if (taxRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tax rate cannot be negative: " + taxRate);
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
