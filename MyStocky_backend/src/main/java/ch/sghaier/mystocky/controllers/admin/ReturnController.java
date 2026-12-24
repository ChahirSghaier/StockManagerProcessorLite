package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.internal.ReturnService;
import ch.sghaier.mystocky.returns.internal.ReturnFilter;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/returns")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ReturnController {

    private final ReturnService returnService;
    private final IntentLogService intentLogService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> create(@RequestBody CreateReturnRequest request) {
        List<ReturnOrderLine> lines = request.lines().stream()
            .map(l -> new ReturnOrderLine(l.productId(), l.unit(), l.quantity(),
                l.originalMovementId(), l.reason(), l.sourceInvoiceReturnId()))
            .toList();
        ReturnOrderId id = returnService.create(request.direction(), request.locationCode(),
            lines, currentUserProvider.getCurrentUserId());
        return ResponseEntity.ok(Map.of("returnOrderId", id.toString()));
    }

    @PostMapping("/{id}/confirm")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> confirm(@PathVariable String id) {
        returnService.confirm(ReturnOrderId.fromString(id));
        return ResponseEntity.ok(Map.of("returnOrderId", id, "status", "CONFIRMED"));
    }

    @PostMapping("/{id}/complete")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> complete(@PathVariable String id) {
        long start = System.currentTimeMillis();
        ReturnService.CompleteResult result = returnService.complete(ReturnOrderId.fromString(id));
        long durationMs = System.currentTimeMillis() - start;
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", result.success());
        response.put("returnOrderId", id);
        if (result.movementId() != null) response.put("movementId", result.movementId());
        if (result.errorMessage() != null) response.put("error", result.errorMessage());

        String userId = currentUserProvider.getCurrentUserId();
        intentLogService.recordIntent(
            "RETURN_EXECUTION",
            id,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"returnOrderId\":\"" + id + "\"}",
            "{\"movementId\":\"" + (result.movementId() != null ? result.movementId() : "") + "\",\"success\":" + result.success() + "}",
            result.success(),
            durationMs
        );

        return result.success() ? ResponseEntity.ok(response) : ResponseEntity.badRequest().body(response);
    }

    @PostMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> cancel(@PathVariable String id) {
        returnService.cancel(ReturnOrderId.fromString(id));
        return ResponseEntity.ok(Map.of("returnOrderId", id, "status", "CANCELLED"));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<Map<String, Object>> get(@PathVariable String id) {
        ReturnOrder ro = returnService.getReturn(ReturnOrderId.fromString(id));
        return ResponseEntity.ok(toMap(ro));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<Map<String, Object>>> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String returnDirection,
            @RequestParam(required = false) String locationCode,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo
    ) {
        int safePage = page == null ? 0 : page;
        int safePageSize = pageSize == null ? 20 : pageSize;
        Pageable pageable = PageRequest.of(safePage, safePageSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        ReturnFilter filter = new ReturnFilter(search, status, returnDirection, locationCode, dateFrom, dateTo);
        Page<ReturnOrder> returnPage = returnService.listAll(pageable, filter);

        PagedResponse<Map<String, Object>> response = PagedResponse.<Map<String, Object>>builder()
                .content(returnPage.getContent().stream().map(this::toMap).toList())
                .page(returnPage.getNumber())
                .pageSize(returnPage.getSize())
                .totalElements(returnPage.getTotalElements())
                .totalPages(returnPage.getTotalPages())
                .hasNext(returnPage.hasNext())
                .hasPrevious(returnPage.hasPrevious())
                .build();

        return ResponseEntity.ok(response);
    }

    private Map<String, Object> toMap(ReturnOrder ro) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("returnOrderId", ro.id().toString());
        m.put("status", ro.status().name());
        m.put("direction", ro.direction().name());
        m.put("locationCode", ro.locationCode());
        m.put("createdAt", ro.createdAt().toString());
        m.put("completedAt", ro.completedAt() != null ? ro.completedAt().toString() : null);
        m.put("createdBy", ro.createdBy());
        m.put("lines", ro.lines().stream().map(this::lineToMap).toList());
        return m;
    }

    private Map<String, Object> lineToMap(ReturnOrderLine line) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("productId", line.productId());
        m.put("unit", line.unit());
        m.put("quantity", line.quantity());
        m.put("originalMovementId", line.originalMovementId());
        m.put("sourceInvoiceReturnId", line.sourceInvoiceReturnId());
        m.put("reason", line.reason());
        return m;
    }

    public record CreateReturnRequest(ReturnDirection direction, String locationCode,
                                       String createdBy, List<LineRequest> lines) {}
    public record LineRequest(String productId, String unit, double quantity,
                               String originalMovementId, String reason, String sourceInvoiceReturnId) {}
}
