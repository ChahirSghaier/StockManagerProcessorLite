package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.inventory.api.InventorySessionDisplayPort;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Set;

@Component
@Profile("test")
public class InMemoryInventorySessionDisplayAdapter implements InventorySessionDisplayPort {
    @Override
    public InventorySessionDisplayData load(String userId, Set<String> productIds) {
        return new InventorySessionDisplayData(userId, Map.of());
    }
}
