package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.inventory.api.dto.CancelSessionRequest;
import ch.sghaier.mystocky.inventory.api.dto.CreateInventorySessionRequest;
import ch.sghaier.mystocky.inventory.api.dto.InventorySessionLineResponse;
import ch.sghaier.mystocky.inventory.api.dto.InventorySessionResponse;
import ch.sghaier.mystocky.inventory.api.dto.RecordCountRequest;
import ch.sghaier.mystocky.inventory.application.session.CreateInventorySessionCommand;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionLineView;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionPageView;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionUseCase;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionView;
import ch.sghaier.mystocky.inventory.application.session.RecordInventoryCountCommand;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/inventory/sessions")
@RequiredArgsConstructor
public class InventorySessionController {

    private final InventorySessionUseCase inventorySessions;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> create(@RequestBody CreateInventorySessionRequest request) {
        String currentUser = currentUserProvider.getCurrentUserId();
        InventorySessionView result = inventorySessions.create(new CreateInventorySessionCommand(
                request.scope(), request.scopeLocationCode(), currentUser, request.notes()));
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(result));
    }

    @PostMapping("/{id}/open")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> open(@PathVariable String id) {
        return ResponseEntity.ok(toResponse(inventorySessions.open(id)));
    }

    @PostMapping("/{id}/record-count")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> recordCount(
            @PathVariable String id,
            @RequestBody RecordCountRequest request) {
        InventorySessionView result = inventorySessions.recordCount(new RecordInventoryCountCommand(
                id, request.productId(), request.unit(), request.countedQuantity()));
        return ResponseEntity.ok(toResponse(result));
    }

    @PostMapping("/{id}/submit")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> submit(@PathVariable String id) {
        return ResponseEntity.ok(toResponse(inventorySessions.submit(id)));
    }

    @PostMapping("/{id}/approve")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> approve(@PathVariable String id) {
        return ResponseEntity.ok(toResponse(inventorySessions.approve(id)));
    }

    @PostMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InventorySessionResponse> cancel(
            @PathVariable String id,
            @RequestBody CancelSessionRequest request) {
        return ResponseEntity.ok(toResponse(inventorySessions.cancel(id, request.reason())));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<InventorySessionResponse> getById(@PathVariable String id) {
        return ResponseEntity.ok(toResponse(inventorySessions.get(id)));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<InventorySessionResponse>> listAll(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        InventorySessionPageView result = inventorySessions.list(page, pageSize);
        List<InventorySessionResponse> responses = result.content().stream().map(this::toResponse).toList();
        PagedResponse<InventorySessionResponse> response = PagedResponse.<InventorySessionResponse>builder()
                .content(responses)
                .page(result.page())
                .pageSize(result.pageSize())
                .totalElements(result.totalElements())
                .totalPages(result.totalPages())
                .hasNext(result.hasNext())
                .hasPrevious(result.hasPrevious())
                .build();
        return ResponseEntity.ok(response);
    }

    private InventorySessionResponse toResponse(InventorySessionView view) {
        List<InventorySessionLineResponse> lines = view.lines().stream().map(this::toLineResponse).toList();
        return new InventorySessionResponse(
                view.id(), view.sessionNumber(), view.status(), view.scope(), view.scopeLocationCode(),
                view.createdBy(), view.createdByName(), view.startedAt(), view.completedAt(), view.approvedAt(),
                view.cancelledAt(), view.cancelReason(), view.totalExpected(), view.totalCounted(),
                view.totalDifference(), view.notes(), view.createdAt(), view.updatedAt(), lines);
    }

    private InventorySessionLineResponse toLineResponse(InventorySessionLineView view) {
        return new InventorySessionLineResponse(
                view.id(), view.productId(), view.label(), view.sku(), view.locationCode(), view.unit(),
                view.expectedQuantity(), view.countedQuantity(), view.difference(), view.reason(),
                view.countedAt(), view.countedBy(), view.status());
    }
}
