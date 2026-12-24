package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.stock.TransferItemResponse;
import ch.sghaier.mystocky.dto.stock.TransferItemRequest;
import ch.sghaier.mystocky.dto.stock.TransferRequest;
import ch.sghaier.mystocky.dto.stock.TransferResponse;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferCommand;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferUseCase;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferRequestLine;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferResult;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/stock/transfers")
@RequiredArgsConstructor
public class AdminTransferController {

    private final ImmediateTransferUseCase transferUseCase;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<TransferResponse> transfer(@RequestBody TransferRequest request) {
        ImmediateTransferResult result = transferUseCase.execute(toCommand(request));
        TransferResponse response = TransferResponse.builder()
                .transferId(result.transferId())
                .status(result.status())
                .fromLocationCode(result.fromLocationCode())
                .toLocationCode(result.toLocationCode())
                .items(result.items().stream().map(item -> TransferItemResponse.builder()
                        .productId(item.productId())
                        .sku(item.sku())
                        .productName(item.productName())
                        .quantity(item.quantity())
                        .unit(item.unit())
                        .build()).toList())
                .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    private ImmediateTransferCommand toCommand(TransferRequest request) {
        if (request == null) return null;
        var items = request.getItems() == null ? null : request.getItems().stream()
                .map(this::toRequestLine)
                .toList();
        return new ImmediateTransferCommand(request.getFromLocationCode(), request.getToLocationCode(),
                request.getIdempotencyKey(), items);
    }

    private ImmediateTransferRequestLine toRequestLine(TransferItemRequest item) {
        return item == null ? null : new ImmediateTransferRequestLine(item.getProductId(), item.getQuantity());
    }
}
