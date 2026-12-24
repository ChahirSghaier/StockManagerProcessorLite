package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.services.IntentLogService;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.locks.Lock;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class IntentArbitrationEngine {

    private final ResourceLockManager lockManager;
    private final ConflictDetector conflictDetector;
    private final ExecutionPlanBuilder planBuilder;
    private final CausalEdgeEmitter edgeEmitter;
    private final IntentLogService intentLogService;
    private final IntentGraphService graphService;
    private final JpaIntentLogRepository intentLogRepository;
    private final JpaStockMovementRepository stockMovementRepository;

    public <T> ExecutionPlan execute(IntentDecision decision, Supplier<T> domainLogic) {
        List<String> parentIds = deriveCausalParents(decision);
        IntentDecision enriched = new IntentDecision(
                decision.intentId(), decision.kind(), decision.entityId(),
                decision.timestamp(), decision.correlationId(),
                decision.priorityClass(), decision.resourceKey(),
                decision.requiredLocks(), decision.payload(), parentIds);

        Lock lock = lockManager.acquire(enriched.resourceKey());
        try {
            CausalGraph graph = buildCausalContext(enriched);
            List<IntentDecision> activePool = fetchActivePool(enriched);

            ConflictSet conflicts = conflictDetector.detect(enriched, activePool, graph);
            ExecutionPlan plan = planBuilder.build(enriched, conflicts, activePool);

            if (!plan.canProceed()) {
                log.warn("Intent {} ({}) rejected by arbitration: {}",
                        enriched.intentId(), enriched.kind(), plan.rejected());
                return plan;
            }

            T result = domainLogic.get();

            IntentLogJpa recorded = intentLogService.recordIntent(
                    enriched.kind(), enriched.correlationId(), "ARBITRATION_ENGINE",
                    "system", enriched.resourceKey(),
                    enriched.payload(), result != null ? result.toString() : "",
                    true, 0L);

            emitCrossIntentEdges(enriched, recorded);

            if (!plan.compensations().isEmpty()) {
                emitCompensationEdges(enriched);
            }

            log.info("Intent {} ({}) accepted by arbitration. plan={}",
                    enriched.intentId(), enriched.kind(), plan);
            return plan;

        } catch (Exception e) {
            log.error("Arbitration failed for intent {} ({}): {}",
                    enriched.intentId(), enriched.kind(), e.getMessage());
            throw e;
        } finally {
            lockManager.release(lock);
        }
    }

    public ExecutionPlan process(IntentDecision decision) {
        return execute(decision, () -> null);
    }

    private List<String> deriveCausalParents(IntentDecision decision) {
        return intentLogRepository.findAllOrderByEmittedAtDesc(PageRequest.of(0, 10))
                .getContent().stream()
                .filter(i -> !i.getId().equals(decision.intentId()))
                .filter(i -> {
                    String iResourceKey = IntentDecisionMapper.deriveResourceKey(
                            i.getKind(), IntentDecisionMapper.deriveEntityId(i.getKind(), i.getPayload()));
                    return iResourceKey.equals(decision.resourceKey());
                })
                .sorted(Comparator.comparing(IntentLogJpa::getEmittedAt).reversed())
                .limit(2)
                .map(IntentLogJpa::getId)
                .toList();
    }

    private List<IntentDecision> fetchActivePool(IntentDecision decision) {
        return intentLogRepository
                .findByEmittedAtBetweenOrderByEmittedAtDesc(
                        LocalDateTime.now().minusSeconds(30), LocalDateTime.now())
                .stream()
                .filter(i -> !i.getId().equals(decision.intentId()))
                .map(i -> IntentDecisionMapper.fromIntentData(
                        i.getId(), i.getKind(), i.getCorrelationId(),
                        i.getPayload(), i.getEmittedAt()))
                .filter(d -> d.resourceKey().equals(decision.resourceKey()))
                .toList();
    }

    private CausalGraph buildCausalContext(IntentDecision decision) {
        Optional<IntentLogJpa> recent = intentLogRepository
                .findByKind(decision.kind(), PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "emittedAt")))
                .getContent().stream().findFirst();
        if (recent.isPresent()) {
            try {
                return graphService.buildGraph(recent.get().getId(), 3);
            } catch (Exception e) {
                log.debug("Could not build causal context: {}", e.getMessage());
            }
        }
        return null;
    }

    private void emitCrossIntentEdges(IntentDecision decision, IntentLogJpa recorded) {
        if (decision.causalParents().isEmpty()) return;

        var movements = stockMovementRepository.findByOriginTypeAndOriginId(
                mapKindToOriginType(decision.kind()), decision.correlationId());
        if (movements.isEmpty()) return;

        for (String parentId : decision.causalParents()) {
            intentLogRepository.findById(parentId).ifPresent(parentIntent -> {
                var parentMovements = stockMovementRepository.findByOriginTypeAndOriginId(
                        mapKindToOriginType(parentIntent.getKind()), parentIntent.getCorrelationId());
                for (var parentMv : parentMovements) {
                    CausalEdgeJpa edge = edgeEmitter.emitCompensates(movements.get(0).getId(), parentMv.getId());
                    if (edge != null) {
                        log.debug("COMPENSATES edge: {} -> {}", movements.get(0).getId(), parentMv.getId());
                    }
                }
            });
        }
    }

    private void emitCompensationEdges(IntentDecision decision) {
        var movements = stockMovementRepository.findByOriginTypeAndOriginId(
                mapKindToOriginType(decision.kind()), decision.correlationId());
        if (movements.isEmpty()) return;
        for (var mv : movements) {
            edgeEmitter.emitOverrules(mv.getId(), "ARBITRATION:" + decision.intentId());
        }
    }

    private String mapKindToOriginType(String kind) {
        if (kind == null) return "";
        return switch (kind) {
            case "PURCHASE_RECEIPT" -> "PURCHASE";
            case "SALES_FULFILLMENT" -> "SALE";
            case "TRANSFER_EXECUTION" -> "TRANSFER";
            case "RETURN_EXECUTION" -> "RETURN";
            case "MANUAL_ADJUSTMENT" -> "MANUAL";
            default -> kind;
        };
    }
}
