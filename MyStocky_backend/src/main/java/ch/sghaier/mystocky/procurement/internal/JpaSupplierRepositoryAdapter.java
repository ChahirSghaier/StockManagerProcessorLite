package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.domain.jparepo.JpaSupplierRepository;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.persistence.SupplierJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Component
@Profile("jpa")
@RequiredArgsConstructor
public class JpaSupplierRepositoryAdapter implements SupplierRepository {

    private final JpaSupplierRepository springRepo;

    @Override
    @Transactional
    public void save(Supplier supplier) {
        SupplierJpa entity = springRepo.findById(supplier.id().toString())
            .orElseGet(SupplierJpa::new);
        entity.setId(supplier.id().toString());
        entity.setName(supplier.name());
        entity.setCode(supplier.code());
        entity.setMatriculeFiscal(supplier.matriculeFiscal());
        entity.setContactEmail(supplier.contactEmail());
        entity.setPhone(supplier.phone());
        entity.setActive(supplier.active());
        springRepo.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public Supplier findById(SupplierId id) {
        return springRepo.findById(id.toString())
            .map(this::toDomain)
            .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Supplier> findAll() {
        return springRepo.findAll().stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Supplier findByCode(String code) {
        return springRepo.findByCode(code)
            .map(this::toDomain)
            .orElse(null);
    }

    private Supplier toDomain(SupplierJpa entity) {
        Supplier supplier = new Supplier(SupplierId.fromString(entity.getId()), entity.getName(), entity.getCode());
        supplier.setMatriculeFiscal(entity.getMatriculeFiscal());
        supplier.updateContact(entity.getContactEmail(), entity.getPhone());
        if (!entity.isActive()) {
            supplier.deactivate();
        }
        return supplier;
    }
}
