package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;

public interface FactureProcessor {

    TypeFacture getType();


    void process(Facture facture, String userId);

    default void validateBeforePayment(Facture facture, String userId) {
        process(facture, userId);
    }

    default void applyStockAfterFirstPayment(Facture facture, String userId) {
    }
}
