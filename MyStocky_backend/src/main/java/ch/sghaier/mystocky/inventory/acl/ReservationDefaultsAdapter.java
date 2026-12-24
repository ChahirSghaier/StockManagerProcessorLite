package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.inventory.api.ReservationDefaultsPort;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import org.springframework.stereotype.Component;

@Component
public class ReservationDefaultsAdapter implements ReservationDefaultsPort {
    private final DefaultLocationResolver defaultLocationResolver;

    public ReservationDefaultsAdapter(DefaultLocationResolver defaultLocationResolver) {
        this.defaultLocationResolver = defaultLocationResolver;
    }

    @Override
    public String defaultLocationCode() {
        return defaultLocationResolver.getDefaultLocationCode();
    }
}
