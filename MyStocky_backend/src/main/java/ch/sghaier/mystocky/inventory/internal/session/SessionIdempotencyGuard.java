package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import org.springframework.stereotype.Component;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class SessionIdempotencyGuard {

    private final ConcurrentHashMap<String, Set<String>> committedKeys = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AtomicInteger> attemptCounters = new ConcurrentHashMap<>();

    public int nextAttempt(InventorySessionId sessionId) {
        return attemptCounters
            .computeIfAbsent(sessionId.toString(), k -> new AtomicInteger(0))
            .incrementAndGet();
    }

    public boolean isAlreadyCommitted(InventorySessionLine line, int attempt) {
        String key = idempotencyKey(line.getSessionId(), line.getProductId(), line.getUnit(), attempt);
        Set<String> keys = committedKeys.get(line.getSessionId().toString());
        return keys != null && keys.contains(key);
    }

    public void markCommitted(InventorySessionId sessionId, String productId, String unit, int attempt) {
        String key = idempotencyKey(sessionId, productId, unit, attempt);
        committedKeys.computeIfAbsent(sessionId.toString(), k -> ConcurrentHashMap.newKeySet()).add(key);
    }

    public void clearSession(InventorySessionId sessionId) {
        committedKeys.remove(sessionId.toString());
        attemptCounters.remove(sessionId.toString());
    }

    private static String idempotencyKey(InventorySessionId sessionId, String productId, String unit, int attempt) {
        return sessionId + "::" + productId + "::" + unit + "::attempt=" + attempt;
    }
}
