package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;
import java.math.BigDecimal;

public interface InvoiceReturnEffectsPort {
    void created(Facture invoice, String actorId, BigDecimal quantity, String unit,
                 BigDecimal creditAmount, String creditNumber);

    void cancelled(Facture invoice, String actorId, BigDecimal quantity, String unit, String reason);
}
