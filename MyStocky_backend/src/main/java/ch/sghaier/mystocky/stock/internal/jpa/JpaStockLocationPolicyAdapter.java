package ch.sghaier.mystocky.stock.internal.jpa;

import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.stock.api.StockLocationPolicyPort;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile({"jpa", "test"})
public class JpaStockLocationPolicyAdapter implements StockLocationPolicyPort {
    private final JpaStockLocationRepository locations;

    public JpaStockLocationPolicyAdapter(JpaStockLocationRepository locations) {
        this.locations = locations;
    }

    @Override
    public void validateForMovement(String locationCode, MovementContext context) {
        var location = locations.findByCode(locationCode)
                .orElseThrow(() -> new IllegalArgumentException("Unknown location: " + locationCode));
        LocationUsagePolicy.validateForMovement(location, context);
    }
}
