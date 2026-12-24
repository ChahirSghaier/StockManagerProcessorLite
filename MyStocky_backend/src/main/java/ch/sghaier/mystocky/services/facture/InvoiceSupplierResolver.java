package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.SupplierRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InvoiceSupplierResolver {

    private final SupplierRepository supplierRepository;

    public ResolvedSupplier resolveActive(String fournisseurId) {
        if (fournisseurId == null || fournisseurId.isBlank()) {
            throw new IllegalArgumentException("Fournisseur obligatoire pour une facture d'achat");
        }

        SupplierId supplierId;
        try {
            supplierId = SupplierId.fromString(fournisseurId.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Identifiant fournisseur invalide: " + fournisseurId);
        }

        Supplier supplier = supplierRepository.findById(supplierId);
        if (supplier == null) {
            throw new NotFoundException("Fournisseur introuvable: " + fournisseurId);
        }

        if (!supplier.active()) {
            throw new ConflictException("Fournisseur inactif: " + supplier.name());
        }

        return new ResolvedSupplier(supplier.id().toString(), supplier.name());
    }

    public record ResolvedSupplier(String id, String name) {}
}
