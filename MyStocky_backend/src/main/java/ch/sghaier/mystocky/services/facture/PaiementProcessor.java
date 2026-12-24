package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import org.springframework.stereotype.Service;

@Service
public class PaiementProcessor implements FactureProcessor {

    @Override
    public TypeFacture getType() {
        return TypeFacture.PAIEMENT;
    }

    @Override
    public void process(Facture facture, String userId) {

        facture.marquerCommePayee(userId,facture.getModePaiement(), facture.getMontantPaye());
    }
}

