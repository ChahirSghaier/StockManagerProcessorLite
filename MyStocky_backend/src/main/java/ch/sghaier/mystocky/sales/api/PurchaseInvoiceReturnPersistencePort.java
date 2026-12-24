package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.RetourFacture;
import java.util.Optional;

public interface PurchaseInvoiceReturnPersistencePort {
    Optional<RetourFacture> find(String invoiceId, String returnId);

    void save(String invoiceId, RetourFacture returned);

    void cancel(String invoiceId, String returnId, String actorId, String reason,
                String cancellationMovementId);
}
