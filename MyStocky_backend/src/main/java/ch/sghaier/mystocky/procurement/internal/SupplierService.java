package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class SupplierService {

    private static final Pattern MATRICULE_FISCAL_PATTERN = Pattern.compile("^[A-Z0-9][A-Z0-9./-]{2,31}$");

    private final SupplierRepository supplierRepository;

    public SupplierId create(String name, String code, String matriculeFiscal,
                             String contactEmail, String phone) {
        validateRequired(name, "Nom");
        validateRequired(code, "Code");
        validateMatriculeFiscal(matriculeFiscal);

        if (supplierRepository.findByCode(code) != null) {
            throw new IllegalArgumentException("Code fournisseur déjà existant: " + code);
        }

        SupplierId id = SupplierId.generate();
        Supplier supplier = new Supplier(id, name.trim(), code.trim());
        supplier.setMatriculeFiscal(normalizeMatriculeFiscal(matriculeFiscal));
        supplier.updateContact(trimOrNull(contactEmail), trimOrNull(phone));
        supplierRepository.save(supplier);
        return id;
    }

    @Transactional
    public Supplier update(SupplierId id, String name, String code, String matriculeFiscal,
                           String contactEmail, String phone) {
        Supplier supplier = getSupplier(id);

        validateRequired(name, "Nom");
        validateRequired(code, "Code");
        validateMatriculeFiscal(matriculeFiscal);

        if (!supplier.code().equals(code.trim())) {
            if (supplierRepository.findByCode(code.trim()) != null) {
                throw new IllegalArgumentException("Code fournisseur déjà existant: " + code);
            }
        }

        Supplier updated = new Supplier(id, name.trim(), code.trim());
        updated.setMatriculeFiscal(normalizeMatriculeFiscal(matriculeFiscal));
        updated.updateContact(trimOrNull(contactEmail), trimOrNull(phone));
        if (!supplier.active()) {
            updated.deactivate();
        }
        supplierRepository.save(updated);
        return supplierRepository.findById(id);
    }

    public Supplier getSupplier(SupplierId id) {
        Supplier s = supplierRepository.findById(id);
        if (s == null) throw new IllegalArgumentException("Fournisseur introuvable: " + id);
        return s;
    }

    @Transactional
    public void activate(SupplierId id) {
        Supplier supplier = getSupplier(id);
        supplier.activate();
        supplierRepository.save(supplier);
    }

    @Transactional
    public void deactivate(SupplierId id) {
        Supplier supplier = getSupplier(id);
        supplier.deactivate();
        supplierRepository.save(supplier);
    }

    public PagedResponse<Supplier> listAllPaged(int page, int pageSize) {
        List<Supplier> all = supplierRepository.findAll();
        int start = page * pageSize;
        int end = Math.min(start + pageSize, all.size());
        List<Supplier> content = start < all.size() ? all.subList(start, end) : List.of();
        int totalPages = (int) Math.ceil((double) all.size() / pageSize);
        return PagedResponse.<Supplier>builder()
            .content(content)
            .page(page)
            .pageSize(pageSize)
            .totalElements((long) all.size())
            .totalPages(totalPages)
            .hasNext(end < all.size())
            .hasPrevious(page > 0)
            .build();
    }

    public PagedResponse<Supplier> listFiltered(int page, int pageSize, Boolean activeFilter) {
        List<Supplier> all = supplierRepository.findAll();
        if (activeFilter != null) {
            all = all.stream().filter(s -> s.active() == activeFilter).toList();
        }
        int start = page * pageSize;
        int end = Math.min(start + pageSize, all.size());
        List<Supplier> content = start < all.size() ? all.subList(start, end) : List.of();
        int totalPages = (int) Math.ceil((double) all.size() / pageSize);
        return PagedResponse.<Supplier>builder()
            .content(content)
            .page(page)
            .pageSize(pageSize)
            .totalElements((long) all.size())
            .totalPages(totalPages)
            .hasNext(end < all.size())
            .hasPrevious(page > 0)
            .build();
    }

    private void validateRequired(String value, String fieldName) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(fieldName + " obligatoire");
        }
    }

    private void validateMatriculeFiscal(String matriculeFiscal) {
        if (matriculeFiscal == null || matriculeFiscal.trim().isEmpty()) {
            throw new IllegalArgumentException("Matricule fiscal obligatoire");
        }
        String normalized = matriculeFiscal.trim().toUpperCase();
        if (!MATRICULE_FISCAL_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("Matricule fiscal invalide");
        }
    }

    private String normalizeMatriculeFiscal(String matriculeFiscal) {
        if (matriculeFiscal == null || matriculeFiscal.trim().isEmpty()) {
            return null;
        }
        return matriculeFiscal.trim().toUpperCase();
    }

    private String trimOrNull(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        return value.trim();
    }
}
