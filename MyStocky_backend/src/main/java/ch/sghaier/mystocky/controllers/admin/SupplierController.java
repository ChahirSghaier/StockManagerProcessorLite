package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.procurement.api.dto.CreateSupplierRequest;
import ch.sghaier.mystocky.procurement.api.dto.SupplierResponse;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.SupplierService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/procurement/suppliers")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class SupplierController {

    private final SupplierService supplierService;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<SupplierResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) Boolean active
    ) {
        PagedResponse<Supplier> paged = supplierService.listFiltered(page, pageSize, active);
        List<SupplierResponse> responses = paged.getContent().stream()
            .map(this::toResponse)
            .toList();
        PagedResponse<SupplierResponse> result = PagedResponse.<SupplierResponse>builder()
            .content(responses)
            .page(paged.getPage())
            .pageSize(paged.getPageSize())
            .totalElements(paged.getTotalElements())
            .totalPages(paged.getTotalPages())
            .hasNext(paged.getHasNext())
            .hasPrevious(paged.getHasPrevious())
            .build();
        return ResponseEntity.ok(result);
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<SupplierResponse> getById(@PathVariable String id) {
        Supplier supplier = supplierService.getSupplier(SupplierId.fromString(id));
        return ResponseEntity.ok(toResponse(supplier));
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<SupplierResponse> create(@RequestBody CreateSupplierRequest request) {
        SupplierId id = supplierService.create(
            request.name(), request.code(), request.matriculeFiscal(),
            request.contactEmail(), request.phone());
        Supplier supplier = supplierService.getSupplier(id);
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(supplier));
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<SupplierResponse> update(
            @PathVariable String id,
            @RequestBody CreateSupplierRequest request) {
        Supplier supplier = supplierService.update(
            SupplierId.fromString(id),
            request.name(), request.code(), request.matriculeFiscal(),
            request.contactEmail(), request.phone());
        return ResponseEntity.ok(toResponse(supplier));
    }

    @PatchMapping("/{id}/activation")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<SupplierResponse> toggleActivation(
            @PathVariable String id,
            @RequestBody java.util.Map<String, Boolean> body) {
        Boolean active = body.get("active");
        if (active == null) {
            throw new org.springframework.web.server.ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Champ 'active' obligatoire");
        }
        if (active) {
            supplierService.activate(SupplierId.fromString(id));
        } else {
            supplierService.deactivate(SupplierId.fromString(id));
        }
        Supplier supplier = supplierService.getSupplier(SupplierId.fromString(id));
        return ResponseEntity.ok(toResponse(supplier));
    }

    private SupplierResponse toResponse(Supplier s) {
        return new SupplierResponse(
            s.id().toString(), s.name(), s.code(), s.matriculeFiscal(),
            s.contactEmail(), s.phone(), s.active());
    }
}
