package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.api.ReservationAvailabilityPort;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationAvailabilityService;
import org.springframework.stereotype.Component;

@Component
public class ReservationAvailabilityAdapter implements ReservationAvailabilityPort {
    private final ReservationAvailabilityService availabilityService;

    public ReservationAvailabilityAdapter(ReservationAvailabilityService availabilityService) {
        this.availabilityService = availabilityService;
    }

    @Override
    public double availableQuantity(String productId, String unit) {
        return availabilityService.getAvailableQuantity(productId, unit);
    }
}
