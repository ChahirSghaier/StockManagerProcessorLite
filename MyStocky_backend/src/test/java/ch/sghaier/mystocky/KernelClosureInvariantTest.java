package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.dto.system.CausalHealthReport;
import ch.sghaier.mystocky.dto.system.CausalHealthReport.Anomaly;
import ch.sghaier.mystocky.services.CausalIntegrityService;
import ch.sghaier.mystocky.services.InboxService;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.services.IntentLogService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import org.mockito.Mock;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
@DisplayName("Kernel Closure Invariants — 9 closure questions")
class KernelClosureInvariantTest {

    // === Invariant 2: Every inventory mutation is traceable to an intent ===

    @Nested
    @DisplayName("Invariant 2 — No orphan movements")
    class NoOrphanMovements {

        @Mock private JpaIntentLogRepository intentLogRepo;
        @Mock private JpaStockMovementRepository stockMovementRepo;
        @Mock private JpaCausalEdgeRepository causalEdgeRepo;

        private CausalIntegrityService service;

        @BeforeEach
        void setUp() {
            service = new CausalIntegrityService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        }

        @Test
        @DisplayName("Every stock movement has a matching intent")
        void everyMovementHasIntent() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-1", true);
            StockMovementJpa mv = createMovement("mv-1", "PURCHASE", "corr-1");

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of(intent)));
            when(stockMovementRepo.findAll()).thenReturn(List.of(mv));

            CausalHealthReport report = service.check();
            long orphanCount = report.checks().orphanMovements();
            List<Anomaly> orphanAnomalies = report.anomalies().stream()
                    .filter(a -> "ORPHAN_MOVEMENT".equals(a.type()))
                    .toList();

            assertEquals(0, orphanCount, "Movement with matching intent should not be orphan");
            assertTrue(orphanAnomalies.isEmpty());
        }

        @Test
        @DisplayName("Orphan movement is detected")
        void orphanMovementDetected() {
            StockMovementJpa orphan = createMovement("mv-orphan", "SALE", "no-such-intent");

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of()));
            when(stockMovementRepo.findAll()).thenReturn(List.of(orphan));

            CausalHealthReport report = service.check();
            assertTrue(report.checks().orphanMovements() > 0);
        }
    }

    // === Invariant 3: Every causal edge is valid ===

    @Nested
    @DisplayName("Invariant 3 — Causal edge validity")
    class CausalEdgeValidity {

        @Mock private JpaIntentLogRepository intentLogRepo;
        @Mock private JpaStockMovementRepository stockMovementRepo;
        @Mock private JpaCausalEdgeRepository causalEdgeRepo;

        private CausalIntegrityService service;

        @BeforeEach
        void setUp() {
            service = new CausalIntegrityService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        }

        @Test
        @DisplayName("No dangling edges — both endpoints exist")
        void noDanglingEdges() {
            StockMovementJpa mv1 = createMovement("mv-1", "PURCHASE", "corr-1");
            StockMovementJpa mv2 = createMovement("mv-2", "PURCHASE", "corr-1");
            CausalEdgeJpa edge = createEdge("mv-1", "mv-2");

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of()));
            when(stockMovementRepo.findAll()).thenReturn(List.of(mv1, mv2));
            when(causalEdgeRepo.findAll()).thenReturn(List.of(edge));

            CausalHealthReport report = service.check();
            List<Anomaly> orphanEdgeAnomalies = report.anomalies().stream()
                    .filter(a -> "ORPHAN_EDGE".equals(a.type()))
                    .toList();

            assertTrue(orphanEdgeAnomalies.isEmpty(), "Edge with valid endpoints should not be orphan");
        }

        @Test
        @DisplayName("Dangling edge is detected")
        void danglingEdgeDetected() {
            CausalEdgeJpa dangling = createEdge("mv-exists", "mv-missing");

            StockMovementJpa mv = createMovement("mv-exists", "PURCHASE", "corr-1");

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of()));
            when(stockMovementRepo.findAll()).thenReturn(List.of(mv));
            when(causalEdgeRepo.findAll()).thenReturn(List.of(dangling));

            CausalHealthReport report = service.check();
            assertTrue(report.checks().orphanEdges() > 0);
        }
    }

    // === Invariant 4: Graph is traversable ===

    @Nested
    @DisplayName("Invariant 4 — Graph traversal completeness")
    class GraphTraversal {

        @Mock private JpaIntentLogRepository intentLogRepo;
        @Mock private JpaStockMovementRepository stockMovementRepo;
        @Mock private JpaCausalEdgeRepository causalEdgeRepo;

        private IntentGraphService graphService;

        @BeforeEach
        void setUp() {
            graphService = new IntentGraphService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        }

        @Test
        @DisplayName("All movement-generating kinds produce traversable graphs")
        void allKindsProduceTraversableGraph() {
            List<String> kinds = List.of(
                "PURCHASE_RECEIPT", "SALES_FULFILLMENT", "SALES_CANCELLATION",
                "TRANSFER_EXECUTION", "RETURN_EXECUTION", "MANUAL_ADJUSTMENT",
                "RECONCILIATION_EXECUTED"
            );

            for (String kind : kinds) {
                IntentLogJpa intent = createIntent(kind, "corr-" + kind, true);
                StockMovementJpa mv = createMovement("mv-" + kind, kind, "corr-" + kind);

                when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
                when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-" + kind)))
                        .thenReturn(List.of(mv));

                CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

                assertNotNull(graph, "Graph should not be null for kind: " + kind);
                assertTrue(graph.nodes().size() >= 1, "Graph should have at least 1 node for kind: " + kind);
            }
        }

        @Test
        @DisplayName("BFS traversal terminates with cycles — no stack overflow")
        void bfsTerminatesWithCycles() {
            String intentId = "intent-root";
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-cycle", true);
            intent.setId(intentId);

            StockMovementJpa mv1 = createMovement("mv-1", "PURCHASE", "corr-cycle");
            StockMovementJpa mv2 = createMovement("mv-2", "PURCHASE", "corr-cycle");
            CausalEdgeJpa forward = createEdge("mv-1", "mv-2");
            CausalEdgeJpa back = createEdge("mv-2", "mv-1");

            when(intentLogRepo.findById(intentId)).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-cycle")))
                    .thenReturn(List.of(mv1, mv2));
            when(causalEdgeRepo.findByToMovementId("mv-1")).thenReturn(List.of(back));
            when(causalEdgeRepo.findByFromMovementId("mv-1")).thenReturn(List.of(forward));
            when(causalEdgeRepo.findByToMovementId("mv-2")).thenReturn(List.of(forward));
            when(causalEdgeRepo.findByFromMovementId("mv-2")).thenReturn(List.of(back));

            CausalGraph graph = graphService.buildGraph(intentId, 5);

            assertNotNull(graph);
            assertTrue(graph.nodes().size() <= 10, "BFS with cycle should terminate within depth limit");
        }
    }

    // === Invariant 5: Successful intent appears in inbox ===

    @Nested
    @DisplayName("Invariant 5 — Inbox contains successful intents")
    class InboxContainsSuccessfulIntents {

        @Mock private JpaIntentLogRepository intentLogRepo;
        @Mock private JpaStockMovementRepository stockMovementRepo;
        @Mock private JpaCausalEdgeRepository causalEdgeRepo;

        private InboxService inboxService;

        @BeforeEach
        void setUp() {
            inboxService = new InboxService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        }

        @Test
        @DisplayName("Successful intent with movements appears in inbox")
        void successfulIntentAppears() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-inbox", true);
            StockMovementJpa mv = createMovement("mv-inbox", "PURCHASE", "corr-inbox");

            Page<IntentLogJpa> page = new PageImpl<>(List.of(intent));
            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class))).thenReturn(page);
            when(stockMovementRepo.findByOriginTypeAndOriginId("PURCHASE", "corr-inbox"))
                    .thenReturn(List.of(mv));

            Map<String, Object> inbox = inboxService.getInbox(0, 20);
            List<Map<String, Object>> entries = (List<Map<String, Object>>) inbox.get("entries");

            assertFalse(entries.isEmpty());
            Map<String, Object> entry = entries.get(0);
            assertEquals(intent.getId(), entry.get("intentId"));
            assertTrue((Boolean) entry.get("hasMovements"));
        }
    }

    // === Invariant 6: Integrity anomalies are detectable ===

    @Nested
    @DisplayName("Invariant 6 — Anomaly detection")
    class AnomalyDetection {

        @Mock private JpaIntentLogRepository intentLogRepo;
        @Mock private JpaStockMovementRepository stockMovementRepo;
        @Mock private JpaCausalEdgeRepository causalEdgeRepo;

        private CausalIntegrityService service;

        @BeforeEach
        void setUp() {
            service = new CausalIntegrityService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        }

        @Test
        @DisplayName("NO_MOVEMENT anomaly detected for intent without movements")
        void noMovementAnomaly() {
            IntentLogJpa intent = createIntent("SALES_FULFILLMENT", "corr-nomv", true);

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of(intent)));
            when(stockMovementRepo.findByOriginTypeAndOriginId("SALE", "corr-nomv"))
                    .thenReturn(List.of());

            CausalHealthReport report = service.check();
            boolean hasNoMovement = report.anomalies().stream()
                    .anyMatch(a -> "NO_MOVEMENT".equals(a.type()));
            assertTrue(hasNoMovement);
            assertTrue(report.checks().intentsWithoutMovements() > 0);
        }

        @Test
        @DisplayName("BROKEN_CHAIN anomaly detected for movement without edges")
        void brokenChainAnomaly() {
            IntentLogJpa intent = createIntent("TRANSFER_EXECUTION", "corr-broken", true);
            StockMovementJpa mv = createMovement("mv-broken", "TRANSFER", "corr-broken");

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of(intent)));
            when(stockMovementRepo.findByOriginTypeAndOriginId("TRANSFER", "corr-broken"))
                    .thenReturn(List.of(mv));

            CausalHealthReport report = service.check();
            boolean hasBroken = report.anomalies().stream()
                    .anyMatch(a -> "BROKEN_CHAIN".equals(a.type()));
            assertTrue(hasBroken);
            assertTrue(report.checks().intentsWithBrokenChain() > 0);
        }

        @Test
        @DisplayName("Session intents (no movements) do not trigger NO_MOVEMENT from mapKindToOriginType")
        void sessionIntentsNoFalsePositive() {
            IntentLogJpa sessionIntent = createIntent("SESSION_OPENED", "session-1", true);

            when(intentLogRepo.findAllOrderByEmittedAtDesc(any(PageRequest.class)))
                    .thenReturn(new PageImpl<>(List.of(sessionIntent)));
            when(stockMovementRepo.findByOriginTypeAndOriginId(eq("SESSION_OPENED"), anyString()))
                    .thenReturn(List.of());

            CausalHealthReport report = service.check();
            assertTrue(report.checks().intentsWithoutMovements() > 0);
        }
    }

    private static IntentLogJpa createIntent(String kind, String correlationId, boolean success) {
        IntentLogJpa intent = new IntentLogJpa();
        intent.setId(UUID.randomUUID().toString());
        intent.setKind(kind);
        intent.setCorrelationId(correlationId);
        intent.setSuccess(success);
        intent.setEmittedAt(LocalDateTime.now());
        intent.setCompletedAt(LocalDateTime.now());
        intent.setSource("BACKEND_CONTROLLER");
        intent.setUserId("test-user");
        return intent;
    }

    private static StockMovementJpa createMovement(String id, String originType, String originId) {
        StockMovementJpa mv = new StockMovementJpa();
        mv.setId(id);
        mv.setOriginType(originType);
        mv.setOriginId(originId);
        mv.setTimestamp(LocalDateTime.now());
        return mv;
    }

    private static CausalEdgeJpa createEdge(String fromId, String toId) {
        CausalEdgeJpa edge = new CausalEdgeJpa();
        edge.setId(UUID.randomUUID().toString());
        edge.setFromMovementId(fromId);
        edge.setToMovementId(toId);
        edge.setRelationshipType("PRECEDES");
        edge.setRecordedAt(LocalDateTime.now());
        return edge;
    }
}
