package ch.sghaier.mystocky.inventory.domain.session.events;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import java.time.Instant;

public record InventorySessionOpenedEvent(
    InventorySessionId sessionId,
    String locationCode,
    String createdBy,
    Instant timestamp
) {
    public InventorySessionOpenedEvent(InventorySessionId sessionId, String locationCode, String createdBy) {
        this(sessionId, locationCode, createdBy, Instant.now());
    }
}
