package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.domain.model.Warehouse;
import java.util.List;

public class InventoryPolicy {

    public boolean canTransfer(Warehouse source, Warehouse destination) {
        if (source == null || destination == null) return false;
        if (!source.isActive() || !destination.isActive()) return false;
        if (source.getCode().equals(destination.getCode())) return false;
        return true;
    }

    public boolean canOpenInventorySession(Warehouse warehouse, List<?> activeSessions) {
        if (warehouse == null || !warehouse.isActive()) return false;
        if (activeSessions != null && !activeSessions.isEmpty()) return false;
        return true;
    }
}
