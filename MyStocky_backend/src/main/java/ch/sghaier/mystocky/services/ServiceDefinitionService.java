package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaServiceDefinitionRepository;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.service.ServiceDefinitionResponse;
import ch.sghaier.mystocky.mappers.ServiceDefinitionMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ServiceDefinitionService {

    private final JpaServiceDefinitionRepository repository;
    private final ServiceDefinitionMapper serviceDefinitionMapper;

    public List<ServiceDefinitionJpa> findAll() {
        return repository.findAllByOrderBySortOrder();
    }

    public PagedResponse<ServiceDefinitionResponse> findAllPaged(int page, int pageSize) {
        return PagedResponse.from(repository.findAllByOrderBySortOrder(PageRequest.of(page, pageSize))
                .map(serviceDefinitionMapper::toResponse));
    }

    public PagedResponse<ServiceDefinitionResponse> findActivePaged(int page, int pageSize) {
        return PagedResponse.from(repository.findByActiveTrueOrderBySortOrder(PageRequest.of(page, pageSize))
                .map(serviceDefinitionMapper::toResponse));
    }

    public ServiceDefinitionJpa findByCode(String code) {
        return repository.findByCode(code).orElse(null);
    }

    @Transactional
    public ServiceDefinitionJpa save(ServiceDefinitionJpa def) {
        return repository.save(def);
    }

    @Transactional
    public ServiceDefinitionJpa update(String id, ServiceDefinitionJpa update) {
        ServiceDefinitionJpa existing = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Service not found: " + id));
        applyUpdate(existing, update);
        return repository.save(existing);
    }

    @Transactional
    public void delete(String id) {
        repository.deleteById(id);
    }

    @Transactional
    public List<ServiceDefinitionJpa> saveAll(List<ServiceDefinitionJpa> defs) {
        List<ServiceDefinitionJpa> merged = defs.stream()
                .map(this::mergeForSave)
                .toList();
        return repository.saveAll(merged);
    }

    private ServiceDefinitionJpa mergeForSave(ServiceDefinitionJpa update) {
        ServiceDefinitionJpa target = null;
        if (update.getId() != null && !update.getId().isBlank()) {
            target = repository.findById(update.getId()).orElse(null);
        }
        if (target == null && update.getCode() != null && !update.getCode().isBlank()) {
            target = repository.findByCode(update.getCode()).orElse(null);
        }
        if (target == null) {
            return update;
        }
        applyUpdate(target, update);
        return target;
    }

    private void applyUpdate(ServiceDefinitionJpa target, ServiceDefinitionJpa update) {
        target.setCode(update.getCode());
        target.setLabel(update.getLabel());
        target.setDefaultUnitPrice(update.getDefaultUnitPrice());
        target.setUnit(update.getUnit());
        target.setTaxable(update.getTaxable());
        target.setActive(update.getActive());
        target.setBillable(update.getBillable());
        target.setMandatory(update.getMandatory());
        target.setSortOrder(update.getSortOrder());
        target.setEstimatedDurationMinutes(update.getEstimatedDurationMinutes());
        target.setDefaultCost(update.getDefaultCost());
    }
}
