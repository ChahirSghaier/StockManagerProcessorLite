package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentRequest;
import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentResponse;
import ch.sghaier.mystocky.stock.api.rest.StockCommandResponseMapper;
import ch.sghaier.mystocky.stock.application.StockCommandUseCase;
import ch.sghaier.mystocky.stock.application.StockInitializeUseCase;
import ch.sghaier.mystocky.dto.stock.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/stock")
@RequiredArgsConstructor
public class StockController {

    private final StockWorkflowFacade stockWorkflowFacade;
    private final StockCommandUseCase stockCommandUseCase;
    private final StockInitializeUseCase stockInitializeUseCase;
    private final StockCommandResponseMapper responseMapper;

    @PostMapping("/initialize")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<StockInitializeResponse> initialize(
            @Valid @RequestBody StockInitializeRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader) {
        StockInitializeResponse response = responseMapper.toResponse(stockInitializeUseCase.execute(
                new StockInitializeUseCase.Command(request.productId(), request.locationCode(), request.quantity(),
                        request.unit(), request.reason(), request.notes(), idempotencyKeyHeader)));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/entry")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    public ResponseEntity<StockEntryResponse> entry(
            @Valid @RequestBody StockEntryRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader) {
        StockEntryRequest effective = effectiveEntry(request, idempotencyKeyHeader);
        StockEntryResponse response = responseMapper.toResponse(stockCommandUseCase.entry(
                new StockCommandUseCase.EntryCommand(effective.productId(), effective.locationCode(),
                        effective.quantity(), effective.unit(), effective.reason(), effective.sourceReference(),
                        effective.notes(), effective.idempotencyKey())));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/exit")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    public ResponseEntity<StockExitResponse> exit(
            @Valid @RequestBody StockExitRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader) {
        StockExitRequest effective = new StockExitRequest(
                request.productId(), request.locationCode(), request.quantity(), request.unit(),
                request.reason(), request.destinationReference(), request.notes(),
                resolveHeaderKey(request.idempotencyKey(), idempotencyKeyHeader));
        StockExitResponse response = responseMapper.toResponse(stockCommandUseCase.exit(
                new StockCommandUseCase.ExitCommand(effective.productId(), effective.locationCode(),
                        effective.quantity(), effective.unit(), effective.reason(), effective.destinationReference(),
                        effective.notes(), effective.idempotencyKey())));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/transfer")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<StockTransferResponse> transfer(
            @Valid @RequestBody StockTransferRequest request) {
        StockTransferResponse response = responseMapper.toResponse(stockCommandUseCase.transfer(
                new StockCommandUseCase.TransferCommand(request.productId(), request.sourceLocation(),
                        request.destinationLocation(), request.quantity(), request.unit(), request.reason(),
                        request.notes())));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/adjustment")
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<StockAdjustmentResponse> adjustment(
            @Valid @RequestBody StockAdjustmentRequest request) {
        StockAdjustmentResponse response = responseMapper.toResponse(stockCommandUseCase.adjustment(
                new StockCommandUseCase.AdjustmentCommand(request.productId(), request.locationCode(),
                        request.quantityDelta(), request.unit(), request.reason(), request.reference())));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
    @GetMapping("/history")
    @Intent(IntentType.PROJECTION)
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'AGENT')")
    public ResponseEntity<StockHistoryResponse> history(
            @RequestParam(required = false) String productId,
            @RequestParam(required = false) String locationCode,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) String reason,
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(defaultValue = "0") int offset) {

        StockHistoryResponse response = stockWorkflowFacade.history(
                productId, locationCode, startDate, endDate, reason, limit, offset);
        return ResponseEntity.ok(response);
    }

    private StockEntryRequest effectiveEntry(StockEntryRequest request, String headerKey) {
        return new StockEntryRequest(
                request.productId(), request.locationCode(), request.quantity(), request.unit(),
                request.reason(), request.sourceReference(), request.notes(),
                resolveHeaderKey(request.idempotencyKey(), headerKey));
    }

    private String resolveHeaderKey(String bodyKey, String headerKey) {
        if (bodyKey != null && !bodyKey.isBlank()) {
            return bodyKey;
        }
        return headerKey;
    }
}
