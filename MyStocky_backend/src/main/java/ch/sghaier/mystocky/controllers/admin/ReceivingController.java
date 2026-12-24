package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineCommand;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineResult;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineUseCase;
import ch.sghaier.mystocky.procurement.application.StockReceiptFailedException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/procurement/receiving")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ReceivingController {

    private final ReceivePurchaseOrderLineUseCase receivePurchaseOrderLine;
    private final IntentLogService intentLogService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping("/{orderId}/receive-line")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> receiveLine(
            @PathVariable String orderId, @RequestBody ReceiveRequest request) {
        long start = System.currentTimeMillis();
        PurchaseOrderId id = PurchaseOrderId.fromString(orderId);
        String movementId = null;
        String errorMessage = null;
        boolean success = true;
        try {
            ReceivePurchaseOrderLineResult result = receivePurchaseOrderLine.execute(
                    new ReceivePurchaseOrderLineCommand(id, request.lineIndex(), request.quantity()));
            movementId = result.movementId();
        } catch (StockReceiptFailedException failure) {
            success = false;
            errorMessage = failure.getMessage();
        }
        long durationMs = System.currentTimeMillis() - start;

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", success);
        response.put("purchaseOrderId", orderId);
        response.put("lineIndex", request.lineIndex());
        response.put("quantity", request.quantity());
        if (movementId != null) {
            response.put("movementId", movementId);
        }
        if (errorMessage != null) {
            response.put("error", errorMessage);
        }

        String userId = currentUserProvider.getCurrentUserId();
        String operationCorrelationId = UUID.randomUUID().toString();
        intentLogService.recordIntent(
            "PURCHASE_RECEIPT",
            operationCorrelationId,
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"purchaseOrderId\":\"" + orderId + "\",\"lineIndex\":" + request.lineIndex()
                + ",\"quantity\":" + request.quantity() + "}",
            "{\"movementId\":\"" + (movementId != null ? movementId : "") + "\",\"success\":" + success + "}",
            success,
            durationMs
        );

        return success ? ResponseEntity.ok(response) : ResponseEntity.badRequest().body(response);
    }

    public record ReceiveRequest(int lineIndex, double quantity) {}
}
