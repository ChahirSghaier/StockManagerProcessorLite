package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import ch.sghaier.mystocky.services.StockWriteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class SessionMovementWriter {

    private final StockWriteService stockWriteService;

    @Autowired(required = false)
    private InventoryWriteGuard writeGuard;

    public List<String> writeCorrection(InventorySessionId sessionId, String productId,
                                         String unit, double variance, String locationCode) {
        if (Math.abs(variance) < 0.001) {
            return List.of();
        }

        MovementType type = variance > 0 ? MovementType.IN : MovementType.OUT;
        BigDecimal quantity = BigDecimal.valueOf(Math.abs(variance));

        StockMovementCommand movement = StockMovementCommand.builder()
            .id(UUID.randomUUID().toString())
            .produitId(productId)
            .unite(unit)
            .localisationSource(locationCode)
            .localisationDestination(locationCode)
            .quantite(quantity)
            .type(type)
            .origin("INVENTORY_SESSION")
            .notes("Session correction: " + sessionId)
            .timestamp(LocalDateTime.now())
            .build();

        stockWriteService.writeStockChange(movement);
        log.info("[SESSION] Movement written: product={} unit={} delta={} type={} session={}",
            productId, unit, variance, type, sessionId);

        if (writeGuard != null) {
            writeGuard.recordWrite(productId, locationCode, "sessionAdjustment",
                "INVENTORY_SESSION", WriteContext.SESSION);
        }

        return List.of(movement.getId());
    }
}

