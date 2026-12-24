package ch.sghaier.mystocky.inventory.domain.session.port;

import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;

import java.math.BigDecimal;
import java.util.List;

public interface InventorySnapshotProvider {

    List<SnapshotLine> snapshot(InventoryScope scope, String locationCode);

    record SnapshotLine(
        String productId,
        String locationCode,
        String unit,
        BigDecimal currentQuantity
    ) {}
}
