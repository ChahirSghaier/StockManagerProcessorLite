package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;

import java.util.List;

public record FactureStockState(
        String invoiceId,
        String invoiceNumber,
        TypeFacture type,
        FactureNature nature,
        FactureStatus statut,
        List<LigneFacture> lignes
) {
}
