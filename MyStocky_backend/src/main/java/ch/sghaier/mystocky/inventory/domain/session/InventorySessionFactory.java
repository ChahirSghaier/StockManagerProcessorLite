package ch.sghaier.mystocky.inventory.domain.session;

import ch.sghaier.mystocky.inventory.domain.session.port.InventorySequenceGenerator;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySnapshotProvider;
import java.util.List;

public class InventorySessionFactory {

    private final InventorySnapshotProvider snapshotProvider;
    private final InventorySequenceGenerator sequenceGenerator;

    public InventorySessionFactory(InventorySnapshotProvider snapshotProvider,
                                    InventorySequenceGenerator sequenceGenerator) {
        this.snapshotProvider = snapshotProvider;
        this.sequenceGenerator = sequenceGenerator;
    }

    public InventorySession createDraft(InventoryScope scope, String scopeLocationCode,
                                         String createdBy, String notes) {
        InventorySessionId id = InventorySessionId.generate();
        String sessionNumber = sequenceGenerator.nextSessionNumber();
        InventorySession session = new InventorySession(
            id, sessionNumber, scope, scopeLocationCode, createdBy, notes);

        List<InventorySnapshotProvider.SnapshotLine> snapshot =
            snapshotProvider.snapshot(scope, scopeLocationCode);
        for (InventorySnapshotProvider.SnapshotLine line : snapshot) {
            session.addLine(line.productId(), line.locationCode(),
                line.unit(), line.currentQuantity());
        }

        return session;
    }
}
