package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.inventory.domain.session.InventorySession;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionCorrectionCommittedEvent;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySessionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class SessionAdjustmentService {

    private final InventorySessionRepository sessionRepository;
    private final SessionIdempotencyGuard idempotencyGuard;
    private final SessionMovementWriter movementWriter;

    public List<String> commitCorrections(InventorySessionId sessionId) {
        InventorySession session = sessionRepository.findById(sessionId)
            .orElseThrow(() -> new IllegalArgumentException("Session not found: " + sessionId));

        int attempt = idempotencyGuard.nextAttempt(sessionId);
        List<String> allMovementIds = new ArrayList<>();

        for (InventorySessionLine line : session.getLines()) {
            if (!line.needsAdjustment()) continue;
            if (idempotencyGuard.isAlreadyCommitted(line, attempt)) {
                log.debug("[SESSION] Skipping already committed line: session={} product={} unit={} attempt={}",
                    sessionId, line.getProductId(), line.getUnit(), attempt);
                continue;
            }

            List<String> movementIds = movementWriter.writeCorrection(
                sessionId, line.getProductId(), line.getUnit(),
                line.getDifference().doubleValue(),
                session.getScopeLocationCode());

            allMovementIds.addAll(movementIds);

            InventorySessionCorrectionCommittedEvent event =
                new InventorySessionCorrectionCommittedEvent(
                    sessionId, line.getProductId(), line.getUnit(),
                    line.getDifference().doubleValue(), movementIds);
            log.info("[SESSION] Correction committed: session={} product={} unit={} variance={} attempt={} movements={}",
                sessionId, line.getProductId(), line.getUnit(),
                line.getDifference().doubleValue(), attempt, movementIds);

            idempotencyGuard.markCommitted(sessionId, line.getProductId(), line.getUnit(), attempt);
        }

        sessionRepository.save(session);
        log.info("[SESSION] Corrections applied for session={}: {} movements generated (attempt {})",
            sessionId, allMovementIds.size(), attempt);
        return allMovementIds;
    }
}
