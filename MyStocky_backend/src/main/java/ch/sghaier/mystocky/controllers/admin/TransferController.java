package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.transfer.internal.TransferFilter;
import ch.sghaier.mystocky.transfer.internal.TransferService;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/transfers")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class TransferController {

    private final TransferService transferService;
    private final IntentLogService intentLogService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> create(@RequestBody CreateTransferRequest request) {
        List<TransferOrderLine> lines = request.lines().stream()
            .map(l -> new TransferOrderLine(l.productId(), l.unit(), l.quantity()))
            .toList();
        TransferOrderId id = transferService.create(
            request.sourceLocation(), request.destinationLocation(), lines, request.createdBy());
        return ResponseEntity.ok(Map.of("transferId", id.toString()));
    }

    @PostMapping("/{id}/execute")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> execute(@PathVariable String id) {
        long start = System.currentTimeMillis();
        TransferService.ExecuteResult result = transferService.execute(TransferOrderId.fromString(id));
        long durationMs = System.currentTimeMillis() - start;
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", result.success());
        response.put("transferId", id);
        response.put("outMovementId", result.outMovementId());
        response.put("inMovementId", result.inMovementId());
        if (result.errorMessage() != null) {
            response.put("error", result.errorMessage());
        }

        String userId = currentUserProvider.getCurrentUserId();
        intentLogService.recordIntent(
            "TRANSFER_EXECUTION",
            id,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"transferId\":\"" + id + "\"}",
            "{\"outMovementId\":\"" + (result.outMovementId() != null ? result.outMovementId() : "") + "\",\"inMovementId\":\"" + (result.inMovementId() != null ? result.inMovementId() : "") + "\",\"success\":" + result.success() + "}",
            result.success(),
            durationMs
        );

        return result.success() ? ResponseEntity.ok(response) : ResponseEntity.badRequest().body(response);
    }

    @PostMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> cancel(@PathVariable String id) {
        transferService.cancel(TransferOrderId.fromString(id));
        return ResponseEntity.ok(Map.of("transferId", id, "status", "CANCELLED"));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<Map<String, Object>> get(@PathVariable String id) {
        TransferOrder t = transferService.getTransfer(TransferOrderId.fromString(id));
        return ResponseEntity.ok(toMap(t));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<Map<String, Object>>> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String sourceLocation,
            @RequestParam(required = false) String destinationLocation,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo
    ) {
        int safePage = page == null ? 0 : page;
        int safePageSize = pageSize == null ? 20 : pageSize;
        Pageable pageable = PageRequest.of(safePage, safePageSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        TransferFilter filter = new TransferFilter(search, status, sourceLocation, destinationLocation, dateFrom, dateTo);
        Page<TransferOrder> transferPage = transferService.listAll(pageable, filter);

        PagedResponse<Map<String, Object>> response = PagedResponse.<Map<String, Object>>builder()
                .content(transferPage.getContent().stream().map(this::toMap).toList())
                .page(transferPage.getNumber())
                .pageSize(transferPage.getSize())
                .totalElements(transferPage.getTotalElements())
                .totalPages(transferPage.getTotalPages())
                .hasNext(transferPage.hasNext())
                .hasPrevious(transferPage.hasPrevious())
                .build();

        return ResponseEntity.ok(response);
    }

    private Map<String, Object> toMap(TransferOrder t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("transferId", t.id().toString());
        m.put("sourceLocation", t.sourceLocationCode());
        m.put("destinationLocation", t.destinationLocationCode());
        m.put("status", t.status().name());
        m.put("createdAt", t.createdAt().toString());
        m.put("executedAt", t.executedAt() != null ? t.executedAt().toString() : null);
        m.put("createdBy", t.createdBy());
        m.put("lines", t.lines().stream().map(l -> {
            Map<String, Object> lm = new LinkedHashMap<>();
            lm.put("productId", l.productId());
            lm.put("unit", l.unit());
            lm.put("quantity", l.quantity());
            return lm;
        }).toList());
        return m;
    }

    public record CreateTransferRequest(
        String sourceLocation, String destinationLocation,
        String createdBy, List<LineRequest> lines) {}
    public record LineRequest(String productId, String unit, double quantity) {}
}
