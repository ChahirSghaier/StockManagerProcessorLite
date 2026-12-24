package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.application.InventoryApplicationService;
import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationConsumptionService;
import ch.sghaier.mystocky.sales.api.ReservationPort;
import ch.sghaier.mystocky.sales.api.SalesStockPort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InventorySalesPortAdapter implements SalesStockPort, ReservationPort {

    private final InventoryApplicationService inventoryApplicationService;
    private final ReservationConsumptionService reservationConsumptionService;
    private final ReservationRepository reservationRepository;
    private final InventoryWriteGuard writeGuard;

    @Override
    public MovementResult writeOut(String productId, String locationCode, String unit,
                                   double quantity, String referenceType, String referenceId) {
        try {
            String movementId = inventoryApplicationService.recordOutMovementAndReturnId(
                    productId, locationCode, unit, quantity, "SALE", referenceId);
            writeGuard.recordWrite(productId, locationCode, "sale", "SALE", WriteContext.COMMAND);
            return MovementResult.success(movementId);
        } catch (Exception e) {
            return MovementResult.failure(e.getMessage());
        }
    }

    @Override
    public boolean consume(String reservationId, String referenceType, String referenceId) {
        try {
            reservationConsumptionService.consume(ReservationId.fromString(reservationId));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public String getLocationCode(String reservationId) {
        Reservation reservation = reservationRepository.findById(ReservationId.fromString(reservationId));
        return reservation != null ? reservation.locationCode() : null;
    }
}
