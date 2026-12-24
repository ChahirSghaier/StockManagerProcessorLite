package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.LigneFacture;

import java.util.List;

public final class FactureNatureRules {

    private FactureNatureRules() {
    }

    public static FactureNature resolve(TypeFacture type, List<LigneFacture> lignes) {
        if (type == null) {
            return FactureNature.AUTRE;
        }

        if (!TypeFacture.VENTE.equals(type) && !TypeFacture.ACHAT.equals(type)) {
            return FactureNature.AUTRE;
        }

        if (lignes == null || lignes.isEmpty()) {
            return FactureNature.HORS_STOCK;
        }

        int stockLinkedLines = 0;
        int meaningfulLines = 0;

        for (LigneFacture ligne : lignes) {
            if (ligne == null) {
                continue;
            }

            if (isStockLinkedLine(ligne)) {
                stockLinkedLines++;
            }

            if (isMeaningfulLine(ligne)) {
                meaningfulLines++;
            }
        }

        if (stockLinkedLines == 0) {
            return FactureNature.HORS_STOCK;
        }

        if (stockLinkedLines == meaningfulLines) {
            return FactureNature.STOCK;
        }

        return FactureNature.MIXTE;
    }

    public static boolean hasStockImpact(FactureNature nature) {
        return FactureNature.STOCK.equals(nature) || FactureNature.MIXTE.equals(nature);
    }

    private static boolean isStockLinkedLine(LigneFacture line) {
        if (Boolean.TRUE.equals(line.getHorsStock())) {
            return false;
        }

        if (line.getProduitId() == null || line.getProduitId().isBlank()) {
            return false;
        }

        if (line.getUnite() == null || line.getUnite().isBlank()) {
            return false;
        }

        return line.getQuantite() != null && line.getQuantite() > 0d;
    }

    private static boolean isMeaningfulLine(LigneFacture line) {
        if (line == null) {
            return false;
        }

        if (line.getProduitId() != null && !line.getProduitId().isBlank()) {
            return true;
        }

        if (line.getNomProduit() != null && !line.getNomProduit().isBlank()) {
            return true;
        }

        if (line.getQuantite() != null && line.getQuantite() > 0d) {
            return true;
        }

        return line.getPrixUnitaire() != null && line.getPrixUnitaire().doubleValue() > 0d;
    }
}
