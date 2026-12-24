package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.application.InventoryApplicationService;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InventoryStockWritePortAdapter implements StockWritePort {

    private final InventoryApplicationService inventoryApplicationService;
    private final InventoryWriteGuard writeGuard;

    @Override
    public ReceiptResult recordReceipt(String productId, String locationCode, String unit,
                                        double quantity, String referenceType, String referenceId) {
        try {
            String movementId = inventoryApplicationService.recordInMovementAndReturnId(
                productId, locationCode, unit, quantity,
                "PURCHASE_RECEIPT", referenceId);

            if (writeGuard != null) {
                writeGuard.recordWrite(productId, locationCode, "purchaseReceipt",
                    "PURCHASE_RECEIPT", WriteContext.PURCHASE_RECEIPT);
            }

            return ReceiptResult.success(movementId);
        } catch (Exception e) {
            return ReceiptResult.failure(e.getMessage());
        }
    }
}
