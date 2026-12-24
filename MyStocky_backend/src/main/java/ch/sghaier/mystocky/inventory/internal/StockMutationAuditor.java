package ch.sghaier.mystocky.inventory.internal;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.concurrent.atomic.AtomicLong;

@Component
@Slf4j
public class StockMutationAuditor {

    private final AtomicLong movementProduced = new AtomicLong(0);
    private final AtomicLong movementMissing = new AtomicLong(0);

    public void recordMovementProduced(String productId, String operation, String origin) {
        movementProduced.incrementAndGet();
        log.debug("[STOCK_AUDIT] StockMovement produced for productId={}, operation={}, origin={}",
            productId, operation, origin);
    }

    public void recordMovementMissing(String productId, String operation, String origin) {
        movementMissing.incrementAndGet();
        log.warn("[STOCK_AUDIT] Missing StockMovement for productId={}, operation={}, origin={}",
            productId, operation, origin);
    }

    public long getMovementProducedCount() { return movementProduced.get(); }
    public long getMovementMissingCount() { return movementMissing.get(); }
}
