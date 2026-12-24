package ch.sghaier.mystocky.inventory.domain.session.port;

import ch.sghaier.mystocky.inventory.domain.session.InventorySession;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionStatus;

import java.util.List;
import java.util.Optional;

public interface InventorySessionRepository {

    void save(InventorySession session);

    Optional<InventorySession> findById(InventorySessionId id);

    List<InventorySession> findAll(int page, int size);

    long count();

    boolean existsByStatusIn(List<InventorySessionStatus> statuses);
}
