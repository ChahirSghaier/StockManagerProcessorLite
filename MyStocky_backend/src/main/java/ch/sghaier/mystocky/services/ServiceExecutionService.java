package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.spec.ServiceExecutionFilter;
import ch.sghaier.mystocky.domain.spec.ServiceExecutionSpecification;
import ch.sghaier.mystocky.dto.service.ServiceExecutionResponse;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaServiceExecutionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ServiceExecutionService {

    private final JpaServiceExecutionRepository repository;

    public List<ServiceExecutionJpa> findAll() {
        return repository.findAll();
    }

    public Page<ServiceExecutionResponse> list(ServiceExecutionFilter filter, Pageable pageable) {
        return repository.findAll(
                ServiceExecutionSpecification.withFilter(filter),
                pageable
        ).map(ServiceExecutionResponse::from);
    }

    public ServiceExecutionJpa findById(String id) {
        return repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Service execution not found: " + id));
    }

    public List<ServiceExecutionJpa> findByInvoiceId(String invoiceId) {
        return repository.findByInvoiceIdOrderByLineIndex(invoiceId);
    }

    public ServiceExecutionJpa create(ServiceExecutionJpa execution) {
        execution.setCreatedAt(LocalDateTime.now());
        execution.setStatus("PLANNED");
        return repository.save(execution);
    }

    public List<ServiceExecutionJpa> createForInvoice(String invoiceId, List<LigneFacture> lignes) {
        List<ServiceExecutionJpa> existing = repository.findByInvoiceIdOrderByLineIndex(invoiceId);
        if (!existing.isEmpty()) return existing;

        List<ServiceExecutionJpa> executions = lignes.stream()
                .filter(l -> l.getServiceId() != null || Boolean.TRUE.equals(l.getHorsStock()))
                .map(l -> {
                    ServiceExecutionJpa exec = new ServiceExecutionJpa();
                    exec.setId(UUID.randomUUID().toString());
                    exec.setInvoiceId(invoiceId);
                    exec.setServiceCode(l.getServiceId());
                    exec.setServiceLabel(l.getNomProduit());
                    exec.setLineIndex(lignes.indexOf(l));
                    exec.setStatus("PLANNED");
                    exec.setCreatedAt(LocalDateTime.now());
                    exec.setUpdatedAt(LocalDateTime.now());
                    return exec;
                })
                .toList();

        return repository.saveAll(executions);
    }

    public ServiceExecutionJpa markInProgress(String id) {
        ServiceExecutionJpa exec = findById(id);
        if (!"PLANNED".equals(exec.getStatus())) {
            throw new ConflictException("Cannot start: execution is " + exec.getStatus());
        }
        exec.setStatus("IN_PROGRESS");
        exec.setStartDate(LocalDateTime.now());
        exec.setUpdatedAt(LocalDateTime.now());
        return repository.save(exec);
    }

    public ServiceExecutionJpa markDone(String id) {
        ServiceExecutionJpa exec = findById(id);
        if ("DONE".equals(exec.getStatus())) return exec;
        if ("CANCELLED".equals(exec.getStatus())) {
            throw new ConflictException("Cannot complete a cancelled execution");
        }
        exec.setStatus("DONE");
        exec.setCompletedDate(LocalDateTime.now());
        exec.setUpdatedAt(LocalDateTime.now());
        return repository.save(exec);
    }

    public ServiceExecutionJpa markCancelled(String id, String reason) {
        ServiceExecutionJpa exec = findById(id);
        if ("CANCELLED".equals(exec.getStatus())) return exec;
        if ("DONE".equals(exec.getStatus())) {
            throw new ConflictException("Cannot cancel a completed execution");
        }
        exec.setStatus("CANCELLED");
        exec.setCancelledDate(LocalDateTime.now());
        exec.setCancellationReason(reason);
        exec.setUpdatedAt(LocalDateTime.now());
        return repository.save(exec);
    }

    public List<ServiceExecutionJpa> cancelByInvoiceId(String invoiceId, String reason) {
        List<ServiceExecutionJpa> executions = repository.findByInvoiceIdOrderByLineIndex(invoiceId);
        List<ServiceExecutionJpa> updated = executions.stream()
                .filter(e -> !"CANCELLED".equals(e.getStatus())
                        && !"DONE".equals(e.getStatus()))
                .peek(e -> {
                    e.setStatus("CANCELLED");
                    e.setCancelledDate(LocalDateTime.now());
                    e.setCancellationReason(reason);
                    e.setUpdatedAt(LocalDateTime.now());
                })
                .toList();
        return repository.saveAll(updated);
    }

    public List<ServiceExecutionJpa> restoreByInvoiceId(String invoiceId) {
        List<ServiceExecutionJpa> executions = repository.findByInvoiceIdOrderByLineIndex(invoiceId);
        List<ServiceExecutionJpa> restored = executions.stream()
                .filter(e -> "CANCELLED".equals(e.getStatus()))
                .peek(e -> {
                    e.setStatus("PLANNED");
                    e.setCancelledDate(null);
                    e.setCancellationReason(null);
                    e.setUpdatedAt(LocalDateTime.now());
                })
                .toList();
        return repository.saveAll(restored);
    }

    public void delete(String id) {
        repository.deleteById(id);
    }

    public long countByServiceCodeAndStatus(String serviceCode, String status) {
        return repository.countByServiceCodeAndStatus(serviceCode, status);
    }
}
