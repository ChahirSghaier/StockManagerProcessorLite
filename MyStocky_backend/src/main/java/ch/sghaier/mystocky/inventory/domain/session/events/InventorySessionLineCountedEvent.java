package ch.sghaier.mystocky.inventory.domain.session.events;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import java.time.Instant;

public record InventorySessionLineCountedEvent(
    InventorySessionId sessionId,
    String productId,
    String unit,
    double physicalQuantity,
    double variance,
    Instant timestamp
) {
    public InventorySessionLineCountedEvent(InventorySessionId sessionId, String productId, String unit,
                                             double physicalQuantity, double variance) {
        this(sessionId, productId, unit, physicalQuantity, variance, Instant.now());
    }
}
