package ch.sghaier.mystocky.inventory.domain.session.events;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLineStatus;
import java.time.Instant;
import java.util.Map;

public record InventorySessionCompletedEvent(
    InventorySessionId sessionId,
    String locationCode,
    Map<InventorySessionLineStatus, Integer> summary,
    double totalCorrection,
    Instant timestamp
) {
    public InventorySessionCompletedEvent(InventorySessionId sessionId, String locationCode,
                                           Map<InventorySessionLineStatus, Integer> summary,
                                           double totalCorrection) {
        this(sessionId, locationCode, summary, totalCorrection, Instant.now());
    }
}
