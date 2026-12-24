package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.procurement.api.dto.CreatePurchaseOrderRequest;
import ch.sghaier.mystocky.procurement.api.dto.PurchaseOrderResponse;
import ch.sghaier.mystocky.procurement.application.CreatePurchaseOrderCommand;
import ch.sghaier.mystocky.procurement.application.CreatePurchaseOrderUseCase;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.POFilter;
import ch.sghaier.mystocky.procurement.internal.PurchaseOrderService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/procurement/purchase-orders")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class PurchaseOrderController {

    private final PurchaseOrderService purchaseOrderService;
    private final CreatePurchaseOrderUseCase createPurchaseOrder;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<PurchaseOrderResponse>> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status
    ) {
        int safePage = page == null ? 0 : page;
        int safePageSize = pageSize == null ? 20 : pageSize;
        Pageable pageable = PageRequest.of(safePage, safePageSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        POFilter filter = new POFilter(search, status);
        Page<PurchaseOrder> poPage = purchaseOrderService.listAll(pageable, filter);

        PagedResponse<PurchaseOrderResponse> response = PagedResponse.<PurchaseOrderResponse>builder()
                .content(poPage.getContent().stream().map(PurchaseOrderResponse::from).toList())
                .page(poPage.getNumber())
                .pageSize(poPage.getSize())
                .totalElements(poPage.getTotalElements())
                .totalPages(poPage.getTotalPages())
                .hasNext(poPage.hasNext())
                .hasPrevious(poPage.hasPrevious())
                .build();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<PurchaseOrderResponse> getById(@PathVariable String id) {
        PurchaseOrder order = purchaseOrderService.getOrder(PurchaseOrderId.fromString(id));
        return ResponseEntity.ok(PurchaseOrderResponse.from(order));
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<PurchaseOrderResponse> create(@RequestBody CreatePurchaseOrderRequest request) {
        String userId = currentUserProvider.getCurrentUserId();
        List<CreatePurchaseOrderCommand.Line> lines = request.lines().stream()
            .map(l -> new CreatePurchaseOrderCommand.Line(
                l.productId(),
                l.unit(),
                l.quantity(),
                l.unitPrice(),
                l.discountType(),
                l.discountValue(),
                l.vatApplicable(),
                l.vatRate()
            ))
            .toList();
        PurchaseOrder order = createPurchaseOrder.execute(new CreatePurchaseOrderCommand(
            SupplierId.fromString(request.supplierId()),
            request.locationCode(),
            request.currency(),
            lines,
            userId
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(PurchaseOrderResponse.from(order));
    }

    @PostMapping("/{id}/submit")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> submit(@PathVariable String id) {
        purchaseOrderService.submit(PurchaseOrderId.fromString(id));
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/approve")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> approve(@PathVariable String id) {
        purchaseOrderService.approve(PurchaseOrderId.fromString(id));
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> cancel(@PathVariable String id) {
        purchaseOrderService.cancel(PurchaseOrderId.fromString(id));
        return ResponseEntity.ok().build();
    }
}
