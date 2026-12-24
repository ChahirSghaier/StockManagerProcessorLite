package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.api.ReservationWriteObserver;
import ch.sghaier.mystocky.inventory.internal.InventoryWriteGuard;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import org.springframework.stereotype.Component;

@Component
public class ReservationWriteObserverAdapter implements ReservationWriteObserver {
    private final InventoryWriteGuard writeGuard;

    public ReservationWriteObserverAdapter(InventoryWriteGuard writeGuard) {
        this.writeGuard = writeGuard;
    }

    @Override
    public void reservationConsumed(String productId, String locationCode) {
        writeGuard.recordWrite(productId, locationCode, "reservationConsumption",
                "RESERVATION", WriteContext.RESERVATION_CONSUMPTION);
    }
}
