package ch.sghaier.mystocky.repositories;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;

public interface FactureRepository extends InvoiceRepositoryPort {
    void delete(Facture facture);
}
