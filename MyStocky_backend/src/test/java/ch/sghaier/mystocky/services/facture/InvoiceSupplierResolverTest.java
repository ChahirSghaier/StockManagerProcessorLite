package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.SupplierRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Invoice Supplier Resolver — identity + snapshot authority")
class InvoiceSupplierResolverTest {

    @Mock
    private SupplierRepository supplierRepository;

    @InjectMocks
    private InvoiceSupplierResolver resolver;

    @Test
    @DisplayName("Resolve active supplier — returns id + name snapshot")
    void resolveActiveSupplier() {
        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, "ABC Distribution", "SUP001");
        when(supplierRepository.findById(id)).thenReturn(supplier);

        InvoiceSupplierResolver.ResolvedSupplier result = resolver.resolveActive(id.toString());

        assertNotNull(result);
        assertEquals(id.toString(), result.id());
        assertEquals("ABC Distribution", result.name());
    }

    @Test
    @DisplayName("Resolve null fournisseurId — throws IllegalArgumentException")
    void nullFournisseurIdRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> resolver.resolveActive(null));
    }

    @Test
    @DisplayName("Resolve blank fournisseurId — throws IllegalArgumentException")
    void blankFournisseurIdRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> resolver.resolveActive("   "));
    }

    @Test
    @DisplayName("Resolve invalid UUID format — throws IllegalArgumentException")
    void invalidUuidFormatRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> resolver.resolveActive("not-a-uuid"));
    }

    @Test
    @DisplayName("Resolve unknown supplier — throws NotFoundException")
    void unknownSupplierRejected() {
        SupplierId id = SupplierId.generate();
        when(supplierRepository.findById(id)).thenReturn(null);

        assertThrows(NotFoundException.class,
                () -> resolver.resolveActive(id.toString()));
    }

    @Test
    @DisplayName("Resolve inactive supplier — throws ConflictException")
    void inactiveSupplierRejected() {
        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, "Inactive Co", "SUP002");
        supplier.deactivate();
        when(supplierRepository.findById(id)).thenReturn(supplier);

        assertThrows(ConflictException.class,
                () -> resolver.resolveActive(id.toString()));
    }

    @Test
    @DisplayName("Resolved snapshot is immutable — supplier rename does not affect previous resolution")
    void snapshotImmutability() {
        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, "Original Name", "SUP003");
        when(supplierRepository.findById(id)).thenReturn(supplier);

        InvoiceSupplierResolver.ResolvedSupplier first = resolver.resolveActive(id.toString());
        assertEquals("Original Name", first.name());

        supplier.updateContact("new@email.com", null);
        when(supplierRepository.findById(id)).thenReturn(supplier);
        InvoiceSupplierResolver.ResolvedSupplier second = resolver.resolveActive(id.toString());

        assertEquals("Original Name", second.name());
        assertEquals(first.id(), second.id());
    }
}
