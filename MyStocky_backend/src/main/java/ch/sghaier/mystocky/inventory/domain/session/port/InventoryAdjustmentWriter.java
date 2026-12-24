package ch.sghaier.mystocky.inventory.domain.session.port;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;

import java.util.List;

public interface InventoryAdjustmentWriter {

    void applyAdjustments(List<InventorySessionLine> adjustments, String sessionId);
}
