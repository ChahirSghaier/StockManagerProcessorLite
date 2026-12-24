package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.entities.config.SystemConfigKey;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.SystemConfigService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@DisplayName("Intent Arbitration Engine — concurrency correctness")
class IntentArbitrationEngineTest {

    private InMemoryStore store;
    private ConflictDetector conflictDetector;
    private ExecutionPlanBuilder planBuilder;
    private CausalEdgeEmitter edgeEmitter;
    private IntentArbitrationEngine engine;

    @BeforeEach
    void setUp() {
        store = new InMemoryStore();

        JpaIntentLogRepository intentLogRepo = mockIntentLogRepo(store);
        JpaStockMovementRepository stockMovementRepo = mockStockRepo(store);
        JpaCausalEdgeRepository causalEdgeRepo = mockEdgeRepo(store);

        IntentGraphService graphService = new IntentGraphService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        IntentLogService intentLogService = new IntentLogService(intentLogRepo, causalEdgeRepo, stockMovementRepo);

        ResourceLockManager lockManager = new ResourceLockManager();
        conflictDetector = new ConflictDetectorImpl(graphService);
        SystemConfigService systemConfigService = mock(SystemConfigService.class);
        when(systemConfigService.getBoolean(SystemConfigKey.SYSTEM_IMMUTABLE_BOUND, false)).thenReturn(false);
        planBuilder = new ExecutionPlanBuilder(systemConfigService);
        edgeEmitter = new CausalEdgeEmitter(causalEdgeRepo);

        engine = new IntentArbitrationEngine(
                lockManager, conflictDetector, planBuilder, edgeEmitter,
                intentLogService, graphService, intentLogRepo, stockMovementRepo);
    }

    @Nested
    @DisplayName("IntentDecisionMapper — priority mapping")
    class PriorityMapping {

        @Test
        @DisplayName("SALES_FULFILLMENT and RETURN_EXECUTION are P0_HARD_COMMIT")
        void saleAndReturnAreP0() {
            assertEquals(PriorityClass.P0_HARD_COMMIT, IntentDecisionMapper.mapKindToPriorityClass("SALES_FULFILLMENT"));
            assertEquals(PriorityClass.P0_HARD_COMMIT, IntentDecisionMapper.mapKindToPriorityClass("RETURN_EXECUTION"));
            assertEquals(PriorityClass.P0_HARD_COMMIT, IntentDecisionMapper.mapKindToPriorityClass("SALES_CANCELLATION"));
        }

        @Test
        @DisplayName("TRANSFER_EXECUTION and PURCHASE_RECEIPT are P1_STRUCTURAL")
        void transferAndPurchaseAreP1() {
            assertEquals(PriorityClass.P1_STRUCTURAL, IntentDecisionMapper.mapKindToPriorityClass("TRANSFER_EXECUTION"));
            assertEquals(PriorityClass.P1_STRUCTURAL, IntentDecisionMapper.mapKindToPriorityClass("PURCHASE_RECEIPT"));
        }

        @Test
        @DisplayName("MANUAL_ADJUSTMENT and RECONCILIATION_EXECUTED are P3_OBSERVATION")
        void adjustmentIsP3() {
            assertEquals(PriorityClass.P3_OBSERVATION, IntentDecisionMapper.mapKindToPriorityClass("MANUAL_ADJUSTMENT"));
            assertEquals(PriorityClass.P3_OBSERVATION, IntentDecisionMapper.mapKindToPriorityClass("RECONCILIATION_EXECUTED"));
        }

        @Test
        @DisplayName("Unknown kinds default to P3_OBSERVATION")
        void unknownDefaultsToP3() {
            assertEquals(PriorityClass.P3_OBSERVATION, IntentDecisionMapper.mapKindToPriorityClass("SESSION_OPENED"));
            assertEquals(PriorityClass.P3_OBSERVATION, IntentDecisionMapper.mapKindToPriorityClass("PURCHASE_ORDER_CREATED"));
        }
    }

    @Nested
    @DisplayName("ConflictDetectorImpl — conflict detection")
    class ConflictDetection {

        @Test
        @DisplayName("Same correlationId is identity conflict")
        void sameCorrelationIdIsIdentity() {
            ConflictDetectorImpl detector = new ConflictDetectorImpl(null);
            IntentDecision a = makeDecision("id-1", "SALES_FULFILLMENT", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            IntentDecision b = makeDecision("id-2", "RETURN_EXECUTION", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            assertTrue(detector.isIdentityConflict(a, b));
        }

        @Test
        @DisplayName("Different priority classes are detected as priority conflict")
        void differentPriorityIsConflict() {
            ConflictDetectorImpl detector = new ConflictDetectorImpl(null);
            IntentDecision p0 = makeDecision("id-1", "SALES_FULFILLMENT", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            IntentDecision p3 = makeDecision("id-2", "MANUAL_ADJUSTMENT", "PROD-A", "corr-2", PriorityClass.P3_OBSERVATION);
            assertTrue(detector.isPriorityConflict(p0, p3));
        }

        @Test
        @DisplayName("Same priority is not priority conflict")
        void samePriorityNoConflict() {
            ConflictDetectorImpl detector = new ConflictDetectorImpl(null);
            IntentDecision a = makeDecision("id-1", "SALES_FULFILLMENT", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            IntentDecision b = makeDecision("id-2", "RETURN_EXECUTION", "PROD-B", "corr-2", PriorityClass.P0_HARD_COMMIT);
            assertFalse(detector.isPriorityConflict(a, b));
        }
    }

    @Nested
    @DisplayName("ExecutionPlanBuilder — arbitration rules")
    class ArbitrationRules {

        @Test
        @DisplayName("No conflicts → plan accepts incoming intent")
        void noConflictsAccepts() {
            IntentDecision incoming = makeDecision("id-1", "SALES_FULFILLMENT", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            ExecutionPlan plan = planBuilder.build(incoming, new ConflictSet(List.of()), List.of());
            assertTrue(plan.canProceed());
            assertEquals(1, plan.accepted().size());
        }

        @Test
        @DisplayName("P0 against active P0 for same resource → defer lower (P0 same tier → accept)")
        void p0AgainstP0Accepts() {
            IntentDecision incoming = makeDecision("id-1", "SALES_FULFILLMENT", "PROD-A", "corr-1", PriorityClass.P0_HARD_COMMIT);
            IntentDecision active = makeDecision("id-2", "RETURN_EXECUTION", "PROD-A", "corr-2", PriorityClass.P0_HARD_COMMIT);
            ConflictSet conflicts = new ConflictSet(List.of(
                    new ConflictSet.Conflict(ConflictType.PRIORITY_CONFLICT, "id-2", "stock:PROD-A", "same tier")
            ));
            ExecutionPlan plan = planBuilder.build(incoming, conflicts, List.of(active));
            assertTrue(plan.canProceed(), "P0 with another P0 should proceed (same tier)");
        }

        @Test
        @DisplayName("P3 against P0 → defer P3")
        void p3AgainstP0Defers() {
            IntentDecision incoming = makeDecision("id-1", "MANUAL_ADJUSTMENT", "PROD-A", "corr-1", PriorityClass.P3_OBSERVATION);
            IntentDecision active = makeDecision("id-2", "SALES_FULFILLMENT", "PROD-A", "corr-2", PriorityClass.P0_HARD_COMMIT);
            ConflictSet conflicts = new ConflictSet(List.of(
                    new ConflictSet.Conflict(ConflictType.PRIORITY_CONFLICT, "id-2", "stock:PROD-A", "incoming P3 outranked by active P0")
            ));
            ExecutionPlan plan = planBuilder.build(incoming, conflicts, List.of(active));
            assertFalse(plan.canProceed(), "P3 against P0 should be deferred");
            assertFalse(plan.rejected().isEmpty() && plan.deferred().isEmpty(),
                    "P3 should be deferred, not rejected");
        }
    }

    @Nested
    @DisplayName("IntentArbitrationEngine — integration")
    class EngineIntegration {

        @Test
        @DisplayName("Engine accepts conflict-free intent")
        void acceptsConflictFreeIntent() {
            IntentDecision decision = IntentDecisionMapper.fromIntentData(
                    UUID.randomUUID().toString(), "MANUAL_ADJUSTMENT",
                    "corr-1", "{\"productId\":\"PROD-A\"}", LocalDateTime.now());

            ExecutionPlan plan = engine.process(decision);
            assertTrue(plan.canProceed(), "Conflict-free intent must be accepted");
        }

        @Test
        @DisplayName("Engine records intent via IntentLogService")
        void engineRecordsIntent() {
            IntentDecision decision = IntentDecisionMapper.fromIntentData(
                    UUID.randomUUID().toString(), "MANUAL_ADJUSTMENT",
                    "corr-rec", "{\"productId\":\"PROD-A\"}", LocalDateTime.now());

            engine.execute(decision, () -> {
                StockMovementJpa mv = new StockMovementJpa();
                mv.setId("mv-rec-1");
                mv.setOriginType("MANUAL");
                mv.setOriginId("corr-rec");
                store.movements.add(mv);
                return "ok";
            });

            boolean intentLogged = store.intents.stream()
                    .anyMatch(i -> "corr-rec".equals(i.getCorrelationId()));
            assertTrue(intentLogged, "Intent must be recorded");
        }

        @Test
        @DisplayName("Engine creates COMPENSATES edges for intents with causal parents")
        void engineCreatesCompensatesEdge() {
            String saleCorr = "corr-sale-comp";
            String returnCorr = "corr-return-comp";

            IntentLogJpa saleIntent = new IntentLogJpa();
            saleIntent.setId("sale-intent");
            saleIntent.setKind("SALES_FULFILLMENT");
            saleIntent.setCorrelationId(saleCorr);
            saleIntent.setPayload("{\"productId\":\"PROD-A\"}");
            saleIntent.setEmittedAt(LocalDateTime.now().minusSeconds(10));
            store.intents.add(saleIntent);

            StockMovementJpa saleMv = new StockMovementJpa();
            saleMv.setId("mv-sale-comp");
            saleMv.setOriginType("SALE");
            saleMv.setOriginId(saleCorr);
            store.movements.add(saleMv);

            IntentDecision returnDecision = IntentDecisionMapper.fromIntentData(
                    "return-intent", "RETURN_EXECUTION",
                    returnCorr, "{\"productId\":\"PROD-A\"}", LocalDateTime.now());

            engine.execute(returnDecision, () -> {
                StockMovementJpa returnMv = new StockMovementJpa();
                returnMv.setId("mv-return-comp");
                returnMv.setOriginType("RETURN");
                returnMv.setOriginId(returnCorr);
                store.movements.add(returnMv);
                return "ok";
            });

            boolean hasCompensates = store.edges.stream()
                    .anyMatch(e -> "COMPENSATES".equals(e.getRelationshipType())
                            && "mv-return-comp".equals(e.getFromMovementId())
                            && "mv-sale-comp".equals(e.getToMovementId()));
            assertTrue(hasCompensates,
                    "Engine must create COMPENSATES edge from return movement to sale movement");
        }
    }

    private static IntentDecision makeDecision(String id, String kind, String entityId,
                                                 String correlationId, PriorityClass priority) {
        return new IntentDecision(id, kind, entityId, LocalDateTime.now(),
                correlationId, priority, "stock:" + entityId,
                List.of("stock:" + entityId), "{}", List.of());
    }

    static class InMemoryStore {
        final List<IntentLogJpa> intents = new CopyOnWriteArrayList<>();
        final List<StockMovementJpa> movements = new CopyOnWriteArrayList<>();
        final List<CausalEdgeJpa> edges = new CopyOnWriteArrayList<>();
    }

    private static JpaIntentLogRepository mockIntentLogRepo(InMemoryStore store) {
        JpaIntentLogRepository repo = mock(JpaIntentLogRepository.class);

        when(repo.save(any())).thenAnswer(inv -> {
            IntentLogJpa arg = inv.getArgument(0);
            store.intents.add(arg);
            return arg;
        });

        when(repo.findById(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            return store.intents.stream()
                    .filter(i -> i.getId().equals(id))
                    .findFirst();
        });

        when(repo.findByCorrelationId(anyString())).thenAnswer(inv -> {
            String corr = inv.getArgument(0);
            return store.intents.stream()
                    .filter(i -> corr.equals(i.getCorrelationId()))
                    .findFirst();
        });

        when(repo.findByKind(anyString(), any(PageRequest.class))).thenAnswer(inv -> {
            String kind = inv.getArgument(0);
            PageRequest pr = inv.getArgument(1);
            List<IntentLogJpa> filtered = store.intents.stream()
                    .filter(i -> kind.equals(i.getKind()))
                    .toList();
            return new PageImpl<>(filtered, pr, filtered.size());
        });

        when(repo.findAllOrderByEmittedAtDesc(any(PageRequest.class))).thenAnswer(inv -> {
            PageRequest pr = inv.getArgument(0);
            List<IntentLogJpa> sorted = store.intents.stream()
                    .sorted((a, b) -> b.getEmittedAt().compareTo(a.getEmittedAt()))
                    .toList();
            return new PageImpl<>(sorted, pr, sorted.size());
        });

        when(repo.findByEmittedAtBetweenOrderByEmittedAtDesc(any(), any())).thenAnswer(inv -> {
            LocalDateTime start = inv.getArgument(0);
            LocalDateTime end = inv.getArgument(1);
            return store.intents.stream()
                    .filter(i -> i.getEmittedAt() != null
                            && !i.getEmittedAt().isBefore(start)
                            && !i.getEmittedAt().isAfter(end))
                    .sorted((a, b) -> b.getEmittedAt().compareTo(a.getEmittedAt()))
                    .toList();
        });

        return repo;
    }

    private static JpaStockMovementRepository mockStockRepo(InMemoryStore store) {
        JpaStockMovementRepository repo = mock(JpaStockMovementRepository.class);

        when(repo.findByOriginTypeAndOriginId(anyString(), anyString())).thenAnswer(inv -> {
            String originType = inv.getArgument(0);
            String originId = inv.getArgument(1);
            return store.movements.stream()
                    .filter(m -> originType.equals(m.getOriginType())
                            && originId.equals(m.getOriginId()))
                    .toList();
        });

        when(repo.findById(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            return store.movements.stream()
                    .filter(m -> m.getId().equals(id))
                    .findFirst();
        });

        when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store.movements));

        return repo;
    }

    private static JpaCausalEdgeRepository mockEdgeRepo(InMemoryStore store) {
        JpaCausalEdgeRepository repo = mock(JpaCausalEdgeRepository.class);

        when(repo.save(any())).thenAnswer(inv -> {
            CausalEdgeJpa arg = inv.getArgument(0);
            store.edges.add(arg);
            return arg;
        });

        when(repo.findByFromMovementIdOrToMovementId(anyString(), anyString())).thenAnswer(inv -> {
            String fromId = inv.getArgument(0);
            String toId = inv.getArgument(1);
            return store.edges.stream()
                    .filter(e -> fromId.equals(e.getFromMovementId())
                            || toId.equals(e.getToMovementId()))
                    .toList();
        });

        when(repo.findByFromMovementId(anyString())).thenAnswer(inv -> {
            String fromId = inv.getArgument(0);
            return store.edges.stream()
                    .filter(e -> fromId.equals(e.getFromMovementId()))
                    .toList();
        });

        when(repo.findByToMovementId(anyString())).thenAnswer(inv -> {
            String toId = inv.getArgument(0);
            return store.edges.stream()
                    .filter(e -> toId.equals(e.getToMovementId()))
                    .toList();
        });

        when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store.edges));

        return repo;
    }
}
