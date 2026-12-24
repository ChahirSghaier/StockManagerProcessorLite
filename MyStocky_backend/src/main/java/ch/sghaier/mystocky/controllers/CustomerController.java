package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.config.ComputedSegment;
import ch.sghaier.mystocky.dto.config.CustomerInsights;
import ch.sghaier.mystocky.dto.crm.CustomerResponse;
import ch.sghaier.mystocky.services.CustomerInsightsService;
import ch.sghaier.mystocky.services.CustomerSegmentService;
import ch.sghaier.mystocky.services.CustomerService;
import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/customers")
@RequiredArgsConstructor
public class CustomerController {

    private final CustomerService customerService;
    private final CustomerInsightsService insightsService;
    private final CustomerSegmentService segmentService;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PagedResponse<CustomerResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(customerService.listAllPaged(page, pageSize));
    }

    @GetMapping("/active")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<CustomerResponse>> listActive(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(customerService.listActivePaged(page, pageSize));
    }

    @GetMapping("/search")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<CustomerResponse>> search(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(customerService.searchPaged(q, page, pageSize));
    }

    @GetMapping("/search-paged")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<CustomerResponse>> searchPaged(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int pageSize
    ) {
        return ResponseEntity.ok(customerService.searchPaged(q, page, pageSize));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CustomerJpa> get(@PathVariable Long id) {
        return customerService.getById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/insights")
    @Intent(IntentType.LOOKUP)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CustomerInsights> getInsights(@PathVariable Long id) {
        return ResponseEntity.ok(insightsService.getInsights(id));
    }

    @GetMapping("/{id}/segment")
    @Intent(IntentType.LOOKUP)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ComputedSegment> getSegment(@PathVariable Long id) {
        CustomerInsights insights = insightsService.getInsights(id);
        return ResponseEntity.ok(insights.getComputedSegment());
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CustomerJpa> create(@RequestBody CustomerJpa customer) {
        return ResponseEntity.ok(customerService.create(customer));
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CustomerJpa> update(@PathVariable Long id, @RequestBody CustomerJpa customer) {
        return ResponseEntity.ok(customerService.update(id, customer));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        customerService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
