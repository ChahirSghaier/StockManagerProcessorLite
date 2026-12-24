package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.domain.spec.ServiceExecutionFilter;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.service.ServiceExecutionResponse;
import ch.sghaier.mystocky.services.ServiceExecutionService;
import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/services/executions")
@RequiredArgsConstructor
public class ServiceExecutionController {

    private final ServiceExecutionService service;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ServiceExecutionResponse>> listAll(
            @RequestParam(value = "page", required = false) Integer page,
            @RequestParam(value = "pageSize", required = false) Integer pageSize,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "dateFrom", required = false) String dateFrom,
            @RequestParam(value = "dateTo", required = false) String dateTo,
            @RequestParam(value = "technician", required = false) String technician,
            @RequestParam(value = "customer", required = false) String customer,
            @RequestParam(value = "locationCode", required = false) String locationCode
    ) {
        int p = page != null ? page : 0;
        int ps = pageSize != null ? pageSize : 20;
        Pageable pageable = PageRequest.of(p, ps, Sort.by(Sort.Direction.DESC, "createdAt"));

        ServiceExecutionFilter filter = new ServiceExecutionFilter(
                search, status, technician, customer, locationCode,
                dateFrom != null ? LocalDate.parse(dateFrom).atStartOfDay() : null,
                dateTo != null ? LocalDate.parse(dateTo).atTime(LocalTime.MAX) : null
        );

        Page<ServiceExecutionResponse> resultPage = service.list(filter, pageable);
        PagedResponse<ServiceExecutionResponse> paged = PagedResponse.<ServiceExecutionResponse>builder()
                .content(resultPage.getContent())
                .page(resultPage.getNumber())
                .pageSize(resultPage.getSize())
                .totalElements(resultPage.getTotalElements())
                .totalPages(resultPage.getTotalPages())
                .hasNext(resultPage.hasNext())
                .hasPrevious(resultPage.hasPrevious())
                .build();
        return ResponseEntity.ok(paged);
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ServiceExecutionJpa> findById(@PathVariable String id) {
        return ResponseEntity.ok(service.findById(id));
    }

    @GetMapping("/by-invoice/{invoiceId}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ServiceExecutionJpa>> findByInvoiceId(@PathVariable String invoiceId) {
        return ResponseEntity.ok(service.findByInvoiceId(invoiceId));
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceExecutionJpa> create(@RequestBody ServiceExecutionJpa execution) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(execution));
    }

    @PatchMapping("/{id}/start")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceExecutionJpa> start(@PathVariable String id) {
        return ResponseEntity.ok(service.markInProgress(id));
    }

    @PatchMapping("/{id}/complete")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceExecutionJpa> complete(@PathVariable String id) {
        return ResponseEntity.ok(service.markDone(id));
    }

    @PatchMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ServiceExecutionJpa> cancel(
            @PathVariable String id,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String reason = body != null ? body.get("reason") : null;
        return ResponseEntity.ok(service.markCancelled(id, reason));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
