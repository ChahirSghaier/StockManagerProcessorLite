package ch.sghaier.mystocky.fiscal.tax;

import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;

import java.math.BigDecimal;

/**
 * Position fiscale d'une transaction ou d'un partenaire (S20.2-A).
 * Adapte automatiquement la taxe applicable selon le régime fiscal (standard, exonéré, export).
 */
public enum FiscalPosition {
    /** Régime de droit commun : la taxe nominale s'applique */
    STANDARD,

    /** Régime d'exonération fiscale (ex: attestation d'achat en franchise) -> substitue par la taxe exonérée à 0% */
    EXEMPTED,

    /** Régime d'exportation internationale (hors champ fiscal national) -> substitue par la taxe exonérée à 0% */
    EXPORT;

    /**
     * Adapte la taxe selon la position fiscale et le profil fiscal actif.
     */
    public TaxDefinition mapTax(TaxDefinition baseTax, TaxProfile profile) {
        if (baseTax == null) {
            return null;
        }
        if (this == STANDARD) {
            return baseTax;
        }
        // Pour EXEMPTED ou EXPORT, recherche la taxe exonérée à taux zéro du profil
        if (profile != null) {
            return profile.findTaxByCode("EXO_0")
                    .orElseGet(() -> profile.taxes().stream()
                            .filter(t -> BigDecimal.ZERO.compareTo(t.rate()) == 0)
                            .findFirst()
                            .orElse(baseTax));
        }
        return baseTax;
    }
}
