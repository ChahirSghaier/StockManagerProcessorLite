package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile({"jpa", "test"})
@RequiredArgsConstructor
public class JpaReceivingLocationAdapter implements ReceivingLocationPort {
    private final JpaStockLocationRepository locations;

    @Override
    public void validateForReceiving(String locationCode) {
        StockLocationJpa location = locations.findByCode(locationCode)
                .orElseThrow(() -> new IllegalArgumentException("Location not found for PO: " + locationCode));
        LocationUsagePolicy.validateForMovement(location, MovementContext.RECEIVING);
    }
}
