package ch.sghaier.mystocky.entities.facture;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Récapitulatif fiscal d'une facture, agrégé par code de taxe (S20.2-B1).
 * <p>
 * Chaque ligne de cette liste représente un groupe de taxes identiques
 * (même {@code taxCode}) agrégées sur l'ensemble des lignes de la facture.
 * <p>
 * Ce résumé est persisté en JSON sur la facture ({@code tax_summary_json})
 * et dans la table analytique {@code invoice_tax_summary}.
 * <p>
 * Après validation de la facture ({@code VALIDEE}), ce snapshot est <b>immuable</b>.
 *
 * @param taxCode      Code officiel de la taxe (ex: "TVA_19")
 * @param taxName      Libellé de la taxe (ex: "TVA Normale 19%")
 * @param taxRate      Taux décimal (ex: 0.190)
 * @param taxableBase  Somme cumulée des bases HT pour cette taxe
 * @param taxAmount    Somme cumulée du montant de taxe pour cette taxe
 * @param lineCount    Nombre de lignes de facture soumises à cette taxe
 */
public record InvoiceTaxSummary(
        String taxCode,
        String taxName,
        BigDecimal taxRate,
        BigDecimal taxableBase,
        BigDecimal taxAmount,
        int lineCount,
        TaxTreatment taxTreatment
) {
    public InvoiceTaxSummary {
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
        if (lineCount < 0) {
            throw new IllegalArgumentException("Line count cannot be negative: " + lineCount);
        }
    }

    public InvoiceTaxSummary(
            String taxCode,
            String taxName,
            BigDecimal taxRate,
            BigDecimal taxableBase,
            BigDecimal taxAmount,
            int lineCount
    ) {
        this(taxCode, taxName, taxRate, taxableBase, taxAmount, lineCount,
                "EXO_0".equals(taxCode)
                        ? TaxTreatment.EXEMPT
                        : taxRate.compareTo(BigDecimal.ZERO) == 0
                                ? TaxTreatment.ZERO_RATED
                                : TaxTreatment.TAXABLE);
    }

    public BigDecimal totalTTC() {
        return taxableBase.add(taxAmount);
    }
}
