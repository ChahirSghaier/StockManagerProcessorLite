package ch.sghaier.mystocky.inventory.domain.session.events;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import java.time.Instant;
import java.util.List;

public record InventorySessionCorrectionCommittedEvent(
    InventorySessionId sessionId,
    String productId,
    String unit,
    Double variance,
    List<String> movementIds,
    Instant timestamp
) {
    public InventorySessionCorrectionCommittedEvent(InventorySessionId sessionId, String productId, String unit,
                                                     Double variance, List<String> movementIds) {
        this(sessionId, productId, unit, variance, movementIds, Instant.now());
    }
}
