package ch.sghaier.mystocky.procurement.api;

import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;

public interface SupplierLookupPort {
    Supplier findById(SupplierId id);
}
