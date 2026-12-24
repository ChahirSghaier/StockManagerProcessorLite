package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Supplier Service — create / validate / update / activate")
class SupplierServiceTest {

    @Mock
    private SupplierRepository supplierRepository;

    @InjectMocks
    private SupplierService supplierService;

    // ─── CREATE ─────────────────────────────────────────────

    @Test
    @DisplayName("Create valid supplier — persists all fields")
    void createValidSupplier() {
        when(supplierRepository.findByCode("SUP001")).thenReturn(null);

        SupplierId id = supplierService.create(
            "Fournisseur Alpha", "SUP001", "1234567A",
            "alpha@example.com", "+216 71 000 000");

        assertNotNull(id);
        verify(supplierRepository).save(any(Supplier.class));
    }

    @Test
    @DisplayName("Create normalizes matricule fiscal to uppercase")
    void normalizesMatriculeFiscal() {
        when(supplierRepository.findByCode("SUP002")).thenReturn(null);

        supplierService.create("Beta", "SUP002", "abc123def", null, null);

        verify(supplierRepository).save(argThat(s -> "ABC123DEF".equals(s.matriculeFiscal())));
    }

    // ─── VALIDATION ─────────────────────────────────────────

    @Test
    @DisplayName("Create fails — name required")
    void createFailsNameRequired() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create(null, "SUP001", "1234567A", null, null));
    }

    @Test
    @DisplayName("Create fails — name blank")
    void createFailsNameBlank() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("  ", "SUP001", "1234567A", null, null));
    }

    @Test
    @DisplayName("Create fails — code required")
    void createFailsCodeRequired() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", null, "1234567A", null, null));
    }

    @Test
    @DisplayName("Create fails — matricule fiscal required")
    void createFailsMatriculeRequired() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", "SUP001", null, null, null));
    }

    @Test
    @DisplayName("Create fails — matricule fiscal blank")
    void createFailsMatriculeBlank() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", "SUP001", "  ", null, null));
    }

    @Test
    @DisplayName("Create fails — matricule fiscal too short")
    void createFailsMatriculeTooShort() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", "SUP001", "AB", null, null));
    }

    @Test
    @DisplayName("Create fails — matricule fiscal invalid pattern")
    void createFailsMatriculeInvalidPattern() {
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", "SUP001", "@#$%^&*()", null, null));
    }

    @Test
    @DisplayName("Create fails — duplicate code")
    void createFailsDuplicateCode() {
        Supplier existing = new Supplier(SupplierId.generate(), "Existing", "SUP001");
        when(supplierRepository.findByCode("SUP001")).thenReturn(existing);

        assertThrows(IllegalArgumentException.class,
            () -> supplierService.create("Alpha", "SUP001", "1234567A", null, null));
    }

    // ─── UPDATE ─────────────────────────────────────────────

    @Test
    @DisplayName("Update supplier — persists changes")
    void updateSupplier() {
        SupplierId id = SupplierId.generate();
        Supplier existing = new Supplier(id, "Old Name", "OLD001");
        existing.setMatriculeFiscal("OLDMF123");
        when(supplierRepository.findById(id)).thenReturn(existing);
        when(supplierRepository.findByCode("NEW001")).thenReturn(null);

        supplierService.update(id, "New Name", "NEW001", "NEWMF456", "new@example.com", "+216 99 999 999");

        verify(supplierRepository).save(argThat(s -> s.name().equals("New Name") && s.code().equals("NEW001")));
    }

    @Test
    @DisplayName("Update fails — matricule fiscal invalid")
    void updateFailsMatriculeInvalid() {
        SupplierId id = SupplierId.generate();
        when(supplierRepository.findById(id)).thenReturn(new Supplier(id, "Alpha", "SUP001"));

        assertThrows(IllegalArgumentException.class,
            () -> supplierService.update(id, "Alpha", "SUP001", "@", null, null));
    }

    // ─── ACTIVATE / DEACTIVATE ──────────────────────────────

    @Test
    @DisplayName("Deactivate supplier")
    void deactivateSupplier() {
        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, "Alpha", "SUP001");
        when(supplierRepository.findById(id)).thenReturn(supplier);

        supplierService.deactivate(id);

        verify(supplierRepository).save(argThat(s -> !s.active()));
    }

    @Test
    @DisplayName("Activate supplier")
    void activateSupplier() {
        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, "Alpha", "SUP001");
        supplier.deactivate();
        when(supplierRepository.findById(id)).thenReturn(supplier);

        supplierService.activate(id);

        verify(supplierRepository).save(argThat(Supplier::active));
    }

    @Test
    @DisplayName("Get supplier not found — throws")
    void getSupplierNotFound() {
        when(supplierRepository.findById(any())).thenReturn(null);
        assertThrows(IllegalArgumentException.class,
            () -> supplierService.getSupplier(SupplierId.generate()));
    }

    // ─── CONTACT PERSISTENCE ────────────────────────────────

    @Test
    @DisplayName("Contact fields persisted on create")
    void contactFieldsPersisted() {
        when(supplierRepository.findByCode("SUP003")).thenReturn(null);

        supplierService.create("Gamma", "SUP003", "1234567A", "g@g.com", "+216 71 111 111");

        verify(supplierRepository).save(argThat(s ->
            "g@g.com".equals(s.contactEmail()) && "+216 71 111 111".equals(s.phone())));
    }
}
