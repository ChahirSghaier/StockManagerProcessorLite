package ch.sghaier.mystocky.sales.api;

import ch.sghaier.mystocky.entities.facture.Facture;
import java.util.Optional;

public interface InvoiceRepositoryPort {
    Optional<Facture> findById(String id);
    Optional<Facture> findByNumeroFactureIgnoreCase(String numeroFacture);
    Facture save(Facture facture);
}
