package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class IntentLogService {

    private final JpaIntentLogRepository intentLogRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;
    private final JpaStockMovementRepository stockMovementRepository;

    @Transactional
    public IntentLogJpa recordIntent(
            String kind,
            String correlationId,
            String source,
            String userId,
            String warehouseScope,
            String payload,
            String result,
            boolean success,
            long durationMs
    ) {
        IntentLogJpa logEntry = new IntentLogJpa();
        logEntry.setId(UUID.randomUUID().toString());
        logEntry.setKind(kind);
        logEntry.setCorrelationId(correlationId);
        logEntry.setSource(source);
        logEntry.setUserId(userId);
        logEntry.setLocationScope(warehouseScope);
        logEntry.setPayload(payload);
        logEntry.setResult(result);
        logEntry.setSuccess(success);
        logEntry.setDurationMs(durationMs);
        logEntry.setEmittedAt(LocalDateTime.now().minusNanos(durationMs * 1_000_000));
        logEntry.setCompletedAt(LocalDateTime.now());

        IntentLogJpa saved = intentLogRepository.save(logEntry);
        buildCausalEdges(saved);
        return saved;
    }

    public Page<IntentLogJpa> recent(int page, int size) {
        return intentLogRepository.findAllOrderByEmittedAtDesc(PageRequest.of(page, size));
    }

    public Optional<IntentLogJpa> findById(String id) {
        return intentLogRepository.findById(id);
    }

    public Optional<IntentLogJpa> findByCorrelationId(String correlationId) {
        return intentLogRepository.findByCorrelationId(correlationId);
    }

    public Page<IntentLogJpa> findByKind(String kind, int page, int size) {
        return intentLogRepository.findByKind(kind, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "emittedAt")));
    }

    public long countByKind(String kind) {
        return intentLogRepository.countByKind(kind);
    }

    public long countBySuccess(boolean success) {
        return intentLogRepository.countBySuccess(success);
    }

    public List<CausalEdgeJpa> getCausalEdges(String movementId) {
        return causalEdgeRepository.findByFromMovementIdOrToMovementId(movementId, movementId);
    }

    private void buildCausalEdges(IntentLogJpa intent) {
        var movements = stockMovementRepository.findByOriginTypeAndOriginId(
                mapKindToOriginType(intent.getKind()),
                intent.getCorrelationId()
        );
        if (movements.size() < 2) return;

        for (int i = 0; i < movements.size() - 1; i++) {
            var from = movements.get(i);
            var to = movements.get(i + 1);

            if (causalEdgeRepository.findByFromMovementIdOrToMovementId(from.getId(), to.getId()).isEmpty()) {
                CausalEdgeJpa edge = new CausalEdgeJpa();
                edge.setId(UUID.randomUUID().toString());
                edge.setFromMovementId(from.getId());
                edge.setToMovementId(to.getId());
                edge.setRelationshipType("PRECEDES");
                edge.setRecordedAt(LocalDateTime.now());
                causalEdgeRepository.save(edge);
            }
        }
        log.debug("Built {} causal edges for intent {}", movements.size() - 1, intent.getCorrelationId());
    }

    private String mapKindToOriginType(String kind) {
        if (kind == null) return "";
        switch (kind) {
            case "PURCHASE_RECEIPT": return "PURCHASE";
            case "SALES_FULFILLMENT": return "SALE";
            case "TRANSFER_EXECUTION": return "TRANSFER";
            case "RETURN_EXECUTION": return "RETURN";
            case "MANUAL_ADJUSTMENT": return "MANUAL";
            default: return kind;
        }
    }
}
