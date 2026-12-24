package ch.sghaier.mystocky.domain.stock.application;

import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentRequest;
import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentResponse;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockEntryResponse;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.dto.stock.StockExitResponse;
import ch.sghaier.mystocky.dto.stock.StockTransferRequest;
import ch.sghaier.mystocky.dto.stock.StockTransferResponse;
import ch.sghaier.mystocky.dto.stock.StockHistoryResponse;
import ch.sghaier.mystocky.services.stock.StockWorkflowService;
import ch.sghaier.mystocky.stock.api.rest.StockCommandResponseMapper;
import ch.sghaier.mystocky.stock.application.StockCommandUseCase;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

@Component
@RequiredArgsConstructor
public class StockWorkflowFacade {

    private final StockCommandUseCase stockCommandUseCase;
    private final StockCommandResponseMapper responseMapper;
    private final StockWorkflowService legacyWorkflowService;

    public StockEntryResponse entry(StockEntryRequest request) {
        return responseMapper.toResponse(stockCommandUseCase.entry(new StockCommandUseCase.EntryCommand(
                request.productId(), request.locationCode(), request.quantity(), request.unit(), request.reason(),
                request.sourceReference(), request.notes(), request.idempotencyKey())));
    }

    public List<StockEntryResponse> entryBatch(List<StockEntryRequest> requests) {
        List<StockCommandUseCase.EntryCommand> commands = requests == null ? null : requests.stream()
                .map(request -> new StockCommandUseCase.EntryCommand(request.productId(), request.locationCode(),
                        request.quantity(), request.unit(), request.reason(), request.sourceReference(),
                        request.notes(), request.idempotencyKey()))
                .toList();
        return stockCommandUseCase.entryBatch(commands).stream().map(responseMapper::toResponse).toList();
    }

    public StockExitResponse exit(StockExitRequest request) {
        return responseMapper.toResponse(stockCommandUseCase.exit(new StockCommandUseCase.ExitCommand(
                request.productId(), request.locationCode(), request.quantity(), request.unit(), request.reason(),
                request.destinationReference(), request.notes(), request.idempotencyKey())));
    }

    public List<StockExitResponse> exitBatch(List<StockExitRequest> requests) {
        List<StockCommandUseCase.ExitCommand> commands = requests == null ? null : requests.stream()
                .map(request -> new StockCommandUseCase.ExitCommand(request.productId(), request.locationCode(),
                        request.quantity(), request.unit(), request.reason(), request.destinationReference(),
                        request.notes(), request.idempotencyKey()))
                .toList();
        return stockCommandUseCase.exitBatch(commands).stream().map(responseMapper::toResponse).toList();
    }

    public StockTransferResponse transfer(StockTransferRequest request) {
        return responseMapper.toResponse(stockCommandUseCase.transfer(new StockCommandUseCase.TransferCommand(
                request.productId(), request.sourceLocation(), request.destinationLocation(), request.quantity(),
                request.unit(), request.reason(), request.notes())));
    }

    public StockAdjustmentResponse adjustment(StockAdjustmentRequest request) {
        return responseMapper.toResponse(stockCommandUseCase.adjustment(new StockCommandUseCase.AdjustmentCommand(
                request.productId(), request.locationCode(), request.quantityDelta(), request.unit(),
                request.reason(), request.reference())));
    }

    public StockHistoryResponse history(
            String productId,
            String locationCode,
            LocalDate startDate,
            LocalDate endDate,
            String reason,
            int limit,
            int offset) {
        return legacyWorkflowService.history(
                productId, locationCode, startDate, endDate, reason, limit, offset);
    }
}
