package ch.sghaier.mystocky.stock.api.rest;

import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentResponse;
import ch.sghaier.mystocky.dto.stock.BalanceInfo;
import ch.sghaier.mystocky.dto.stock.StockEntryResponse;
import ch.sghaier.mystocky.dto.stock.StockExitResponse;
import ch.sghaier.mystocky.dto.stock.StockInitializeResponse;
import ch.sghaier.mystocky.dto.stock.StockTransferResponse;
import ch.sghaier.mystocky.stock.application.StockCommandUseCase;
import ch.sghaier.mystocky.stock.domain.StockInitializationResult;
import org.springframework.stereotype.Component;

@Component
public class StockCommandResponseMapper {
    public StockInitializeResponse toResponse(StockInitializationResult result) {
        return new StockInitializeResponse(true, result.requestId(), result.movementId(),
                result.productId(), result.locationCode(), result.quantity(), result.unit(),
                new BalanceInfo(result.previousBalance(), result.newBalance(), 1L),
                result.timestamp(), result.executedBy(), null);
    }

    public StockEntryResponse toResponse(StockCommandUseCase.EntryResult result) {
        return new StockEntryResponse(result.success(), result.requestId(), result.movementId(),
                result.productId(), result.locationCode(), result.quantity(), result.unit(),
                result.balance() == null ? 0.0 : result.balance().previousQuantity(),
                result.balance() == null ? 0.0 : result.balance().newQuantity(),
                result.reason(), result.sourceReference(), toBalance(result.balance()), result.timestamp(),
                result.executedBy(), result.intentLogId());
    }

    public StockExitResponse toResponse(StockCommandUseCase.ExitResult result) {
        return new StockExitResponse(result.success(), result.requestId(), result.movementId(),
                result.productId(), result.locationCode(), result.quantity(), result.unit(),
                result.balance() == null ? 0.0 : result.balance().previousQuantity(),
                result.balance() == null ? 0.0 : result.balance().newQuantity(),
                result.reason(), result.destinationReference(), toBalance(result.balance()), result.timestamp(),
                result.executedBy(), result.intentLogId());
    }

    public StockTransferResponse toResponse(StockCommandUseCase.TransferResult result) {
        return new StockTransferResponse(result.success(), result.requestId(), result.correlationId(),
                result.outgoingMovementId(), result.incomingMovementId(), result.productId(),
                result.sourceLocation(), result.destinationLocation(), result.quantity(), result.unit(),
                result.sourceBalanceBefore(), result.sourceBalanceAfter(), result.destinationBalanceBefore(),
                result.destinationBalanceAfter(), result.timestamp(), result.executedBy(), result.intentLogId());
    }

    public StockAdjustmentResponse toResponse(StockCommandUseCase.AdjustmentResult result) {
        return new StockAdjustmentResponse(result.success(), result.requestId(), result.movementId(),
                result.productId(), result.locationCode(), result.quantityDelta(), result.unit(),
                result.balance().previousQuantity(), result.balance().newQuantity(), result.reason(),
                result.reference(), toBalance(result.balance()), result.timestamp(), result.executedBy(),
                result.intentLogId());
    }

    private BalanceInfo toBalance(StockCommandUseCase.BalanceChange balance) {
        return balance == null ? null : new BalanceInfo(balance.previousQuantity(), balance.newQuantity(), 1L);
    }
}
