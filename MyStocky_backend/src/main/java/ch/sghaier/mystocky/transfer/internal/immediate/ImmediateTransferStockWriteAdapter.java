package ch.sghaier.mystocky.transfer.internal.immediate;

import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.transfer.api.immediate.ImmediateTransferStockWritePort;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferMovement;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
public class ImmediateTransferStockWriteAdapter implements ImmediateTransferStockWritePort {
    private final StockWriteService stockWriteService;

    @Override
    public boolean write(ImmediateTransferMovement movement) {
        boolean outbound = movement.direction() == ImmediateTransferMovement.Direction.OUT;
        return stockWriteService.writeStockChange(StockMovementCommand.builder()
                .produitId(movement.productId())
                .sku(movement.sku())
                .unite(movement.unit())
                .localisationSource(movement.sourceLocationCode())
                .localisationDestination(movement.destinationLocationCode())
                .quantite(movement.quantity())
                .type(outbound ? MovementType.TRANSFER_OUT : MovementType.TRANSFER_IN)
                .origin("TRANSFER")
                .originType(OriginType.TRANSFER)
                .originId(movement.transferId())
                .transferId(movement.transferId())
                .idempotencyKey(movement.idempotencyKey())
                .timestamp(LocalDateTime.now())
                .build());
    }
}
