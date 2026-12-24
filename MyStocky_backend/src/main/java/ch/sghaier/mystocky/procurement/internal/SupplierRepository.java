package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.api.SupplierLookupPort;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import java.util.List;

public interface SupplierRepository extends SupplierLookupPort {
    void save(Supplier supplier);
    List<Supplier> findAll();
    Supplier findByCode(String code);
}
