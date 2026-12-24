package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.application.InventoryApplicationService;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import ch.sghaier.mystocky.transfer.api.MovementWritePort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InventoryMovementWritePortAdapter implements MovementWritePort {

    private final InventoryApplicationService inventoryApplicationService;
    private final InventoryWriteGuard writeGuard;

    @Override
    public MovementResult writeOut(String productId, String locationCode, String unit,
                                   double quantity, String referenceType, String referenceId) {
        try {
            String movementId = inventoryApplicationService.recordOutMovementAndReturnId(
                    productId, locationCode, unit, quantity, "TRANSFER", referenceId);
            writeGuard.recordWrite(productId, locationCode, "transferOut", "TRANSFER", WriteContext.TRANSFER);
            return MovementResult.success(movementId);
        } catch (Exception e) {
            return MovementResult.failure(e.getMessage());
        }
    }

    @Override
    public MovementResult writeIn(String productId, String locationCode, String unit,
                                  double quantity, String referenceType, String referenceId) {
        try {
            String movementId = inventoryApplicationService.recordInMovementAndReturnId(
                    productId, locationCode, unit, quantity, "TRANSFER", referenceId);
            writeGuard.recordWrite(productId, locationCode, "transferIn", "TRANSFER", WriteContext.TRANSFER);
            return MovementResult.success(movementId);
        } catch (Exception e) {
            return MovementResult.failure(e.getMessage());
        }
    }
}
