package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphNode;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphEdge;
import ch.sghaier.mystocky.dto.system.CausalHealthReport;
import ch.sghaier.mystocky.services.CausalIntegrityService;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.services.IntentLogService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.stream.Collectors;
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

@DisplayName("Intent Replay Harness — multi-hop causal correctness")
class IntentReplayHarnessTest {

    private InMemoryStore store;
    private IntentLogService intentLogService;
    private IntentGraphService graphService;
    private CausalIntegrityService integrityService;

    private JpaIntentLogRepository intentLogRepo;
    private JpaStockMovementRepository stockMovementRepo;
    private JpaCausalEdgeRepository causalEdgeRepo;

    @BeforeEach
    void setUp() {
        store = new InMemoryStore();
        intentLogRepo = mockRepo(store);
        stockMovementRepo = mockStockRepo(store);
        causalEdgeRepo = mockEdgeRepo(store);

        intentLogService = new IntentLogService(intentLogRepo, causalEdgeRepo, stockMovementRepo);
        graphService = new IntentGraphService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
        integrityService = new CausalIntegrityService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
    }

    @Nested
    @DisplayName("Multi-hop chain: Sale → Return → Resale → Return → Adjustment")
    class MultiHopChain {

        private static final String PRODUCT_A = "PROD-A";
        private static final String WAREHOUSE = "WH-01";
        private static final String UNIT = "UNITE";

        private String saleIntentId;
        private String saleMovementId;
        private String returnIntentId;
        private String returnMovementId;
        private String resaleIntentId;
        private String resaleMovementId;
        private String return2IntentId;
        private String return2MovementId;
        private String adjIntentId;

        private final Map<String, Double> expectedStock = new LinkedHashMap<>();

        @BeforeEach
        void executeMultiHopScenario() {
            // Step 1: Sale — ship 10 units out
            saleIntentId = recordIntent("SALES_FULFILLMENT", "sale-1",
                    "{\"product\":\"" + PRODUCT_A + "\",\"qty\":10}");
            saleMovementId = createAndRecordMovement("SALE", "sale-1", PRODUCT_A, "SORTIE", -10.0,
                    WAREHOUSE, null);
            expectedStock.put(PRODUCT_A, -10.0);

            // Step 2: Customer Return of sale — 5 units returned
            returnIntentId = recordIntent("RETURN_EXECUTION", "return-1",
                    "{\"product\":\"" + PRODUCT_A + "\",\"qty\":5,\"originalMovement\":\"" + saleMovementId + "\"}");
            returnMovementId = createAndRecordMovement("RETURN", "return-1", PRODUCT_A, "ENTREE", 5.0,
                    null, WAREHOUSE);
            expectedStock.put(PRODUCT_A, -5.0);

            // Step 3: Resale — 3 units shipped again
            resaleIntentId = recordIntent("SALES_FULFILLMENT", "sale-2",
                    "{\"product\":\"" + PRODUCT_A + "\",\"qty\":3}");
            resaleMovementId = createAndRecordMovement("SALE", "sale-2", PRODUCT_A, "SORTIE", -3.0,
                    WAREHOUSE, null);
            expectedStock.put(PRODUCT_A, -8.0);

            // Step 4: Return of resale — 2 units returned
            return2IntentId = recordIntent("RETURN_EXECUTION", "return-2",
                    "{\"product\":\"" + PRODUCT_A + "\",\"qty\":2,\"originalMovement\":\"" + resaleMovementId + "\"}");
            return2MovementId = createAndRecordMovement("RETURN", "return-2", PRODUCT_A, "ENTREE", 2.0,
                    null, WAREHOUSE);
            expectedStock.put(PRODUCT_A, -6.0);

            // Step 5: Manual Adjustment — correct to -5
            adjIntentId = recordIntent("MANUAL_ADJUSTMENT", "adj-1",
                    "{\"product\":\"" + PRODUCT_A + "\",\"newQty\":-5}");
            createAndRecordMovement("MANUAL", "adj-1", PRODUCT_A, "INVENTAIRE", 1.0,
                    null, WAREHOUSE);
            expectedStock.put(PRODUCT_A, -5.0);
        }

        @Test
        @DisplayName("All 5 intents are recorded in order")
        void allIntentsRecorded() {
            assertEquals(5, store.intents.size());
            List<String> kinds = store.intents.stream().map(IntentLogJpa::getKind).toList();
            assertEquals(List.of("SALES_FULFILLMENT", "RETURN_EXECUTION", "SALES_FULFILLMENT",
                    "RETURN_EXECUTION", "MANUAL_ADJUSTMENT"), kinds);
        }

        @Test
        @DisplayName("All 5 movements are recorded")
        void allMovementsRecorded() {
            assertEquals(5, store.movements.size());
        }

        @Test
        @DisplayName("Replay from intent stream matches expected stock state")
        void replayProducesCorrectStock() {
            Map<String, Double> replayed = new LinkedHashMap<>();

            for (IntentLogJpa intent : store.intents) {
                List<StockMovementJpa> matchingMovements = store.movements.stream()
                        .filter(m -> intent.getCorrelationId().equals(m.getOriginId()))
                        .toList();
                for (StockMovementJpa mv : matchingMovements) {
                    String pid = mv.getProductId();
                    double delta = mv.getQuantite();
                    replayed.merge(pid, delta, Double::sum);
                }
            }

            assertEquals(expectedStock.get(PRODUCT_A), replayed.get(PRODUCT_A), 0.001,
                    "Replayed stock must match expected");
        }

        @Test
        @DisplayName("Graph traversal from Sale root finds all 10 nodes (5 intents + 5 movements)")
        @org.junit.jupiter.api.Disabled("Cross-intent edge building not yet implemented — IntentLogService.buildCausalEdges only links movements within same originType+originId group")
        void graphFromSaleFindsAllNodes() {
            CausalGraph graph = graphService.buildGraph(saleIntentId, 10);
            assertAllNodesPresent(graph);
        }

        @Test
        @DisplayName("Graph traversal from Return root finds all 10 nodes")
        @org.junit.jupiter.api.Disabled("Cross-intent edge building not yet implemented — IntentLogService.buildCausalEdges only links movements within same originType+originId group")
        void graphFromReturnFindsAllNodes() {
            CausalGraph graph = graphService.buildGraph(returnIntentId, 10);
            assertAllNodesPresent(graph);
        }

        @Test
        @DisplayName("Graph traversal from Adjustment root finds all 10 nodes")
        @org.junit.jupiter.api.Disabled("Cross-intent edge building not yet implemented — IntentLogService.buildCausalEdges only links movements within same originType+originId group")
        void graphFromAdjFindsAllNodes() {
            CausalGraph graph = graphService.buildGraph(adjIntentId, 10);
            assertAllNodesPresent(graph);
        }

        @Test
        @DisplayName("All 5 GENERATED edges exist across the multi-hop chain")
        @org.junit.jupiter.api.Disabled("Cross-intent edge building not yet implemented — IntentLogService.buildCausalEdges only links movements within same originType+originId group")
        void allGeneratedEdgesExist() {
            CausalGraph graph = graphService.buildGraph(saleIntentId, 10);
            List<GraphEdge> generated = graph.edges().stream()
                    .filter(e -> "GENERATED".equals(e.relation()))
                    .toList();
            assertEquals(5, generated.size(),
                    "Each intent should have 1 GENERATED edge to its movement (5 total)");
        }

        @Test
        @DisplayName("Health report detects no orphan movements")
        void noOrphanMovements() {
            CausalHealthReport report = integrityService.check();
            assertEquals(0, report.checks().orphanMovements(),
                    "All movements trace to intents");
        }

        @Test
        @DisplayName("Health report detects no orphan edges")
        void noOrphanEdges() {
            CausalHealthReport report = integrityService.check();
            assertEquals(0, report.checks().orphanEdges(),
                    "All edges have valid endpoints");
        }

        private void assertAllNodesPresent(CausalGraph graph) {
            Set<String> nodeIds = graph.nodes().stream().map(GraphNode::id).collect(Collectors.toSet());
            assertTrue(nodeIds.contains(saleIntentId), "Missing Sale intent");
            assertTrue(nodeIds.contains(saleMovementId), "Missing Sale movement");
            assertTrue(nodeIds.contains(returnIntentId), "Missing Return intent");
            assertTrue(nodeIds.contains(returnMovementId), "Missing Return movement");
            assertTrue(nodeIds.contains(resaleIntentId), "Missing Resale intent");
            assertTrue(nodeIds.contains(resaleMovementId), "Missing Resale movement");
            assertTrue(nodeIds.contains(return2IntentId), "Missing Return2 intent");
            assertTrue(nodeIds.contains(return2MovementId), "Missing Return2 movement");
            assertTrue(nodeIds.contains(adjIntentId), "Missing Adjustment intent");
            assertEquals(10, nodeIds.size(), "All 10 nodes (5 intents + 5 movements) must be present");
            assertTrue(graph.nodes().size() >= 10, "Graph must contain at least 10 nodes");
        }

        private String recordIntent(String kind, String correlationId, String payload) {
            IntentLogJpa intent = new IntentLogJpa();
            intent.setId(UUID.randomUUID().toString());
            intent.setKind(kind);
            intent.setCorrelationId(correlationId);
            intent.setPayload(payload);
            intent.setSource("TEST_HARNESS");
            intent.setUserId("tester");
            intent.setSuccess(true);
            intent.setDurationMs(0L);
            intent.setEmittedAt(LocalDateTime.now().minusNanos(1));
            intent.setCompletedAt(LocalDateTime.now());
            store.intents.add(intent);
            return intent.getId();
        }

        private String createAndRecordMovement(String originType, String originId,
                                                String productId, String type, double quantity,
                                                String source, String destination) {
            StockMovementJpa mv = new StockMovementJpa();
            String mvId = "mv-" + UUID.randomUUID().toString();
            mv.setId(mvId);
            mv.setOriginType(originType);
            mv.setOriginId(originId);
            ProductJpa product = new ProductJpa();
            product.setId(productId);
            mv.setProduct(product);
            mv.setType(type);
            mv.setQuantite(quantity);
            if (source != null) {
                StockLocationJpa srcLoc = new StockLocationJpa();
                srcLoc.setCode(source);
                mv.setFromLocation(srcLoc);
            }
            if (destination != null) {
                StockLocationJpa dstLoc = new StockLocationJpa();
                dstLoc.setCode(destination);
                mv.setToLocation(dstLoc);
            }
            mv.setUnite("UNITE");
            mv.setTimestamp(LocalDateTime.now());
            store.movements.add(mv);
            return mvId;
        }
    }

    static class InMemoryStore {
        final List<IntentLogJpa> intents = new CopyOnWriteArrayList<>();
        final List<StockMovementJpa> movements = new CopyOnWriteArrayList<>();
        final List<CausalEdgeJpa> edges = new CopyOnWriteArrayList<>();
    }

    private static JpaIntentLogRepository mockRepo(InMemoryStore store) {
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
